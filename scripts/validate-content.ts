import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { EVENT_FACTS } from '../src/config/event';
import { CONTENT_COLLECTIONS, CONTENT_REGISTRY, type ContentMeta } from '../src/config/provenance';
import { DAY_1_PROGRAMME, DAY_2_PROGRAMME, WORKSHOPS_2026 } from '../src/data/programme';

const root = fileURLToPath(new URL('../', import.meta.url));
const issues: string[] = [];
const assets = new Map<string, string>();
const externalLinks = new Set<string>();
const internalLinks = new Map<string, string>();
const navigation = new Map<string, string>();
const validApprovals = new Set(['approved', 'draft', 'placeholder', 'provisional']);
const contentFiles = ['conference.ts', 'faculty.ts', 'landing.ts', 'programme.ts'];
const deadlineField = /(?:deadline|expir(?:y|ation|es))(?:At|Date|Iso)?$/i;
const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
const now = new Date();
const todayInKeralam = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(now);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.(?:tsx?|css)$/.test(file) && !/\.test\.ts$/.test(file) ? [file] : [];
  });
}

function pathExists(urlPath: string) {
  const filename = join(root, 'public', urlPath);
  return existsSync(filename) && statSync(filename).isFile();
}

function recordLink(value: string, location: string, internal = false) {
  if (/^https?:\/\//i.test(value) || value.startsWith('//')) {
    externalLinks.add(value);
  } else if (value.startsWith('/') || (internal && /^[.\w-]/.test(value) && !/^[\w+.-]+:/.test(value))) {
    const pathname = new URL(value, 'https://local.invalid').pathname;
    if (/^\/(?:images|video)\//.test(pathname)) assets.set(pathname, location);
    else if (internal) internalLinks.set(pathname, location);
  }
}

function propertyName(node: ts.PropertyName) {
  return ts.isIdentifier(node) || ts.isStringLiteral(node) ? node.text : undefined;
}

function checkDeadline(value: string, location: string) {
  if (!value.trim()) return;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || (dateOnly.test(value) && new Date(timestamp).toISOString().slice(0, 10) !== value)) {
    issues.push(`${location}: invalid deadline or expiry "${value}"`);
  } else if (dateOnly.test(value) ? value < todayInKeralam : timestamp < now.getTime()) {
    issues.push(`${location}: past deadline or expiry "${value}"`);
  }
}

function checkSessionTime(time: string, location: string) {
  const clock = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i;
  const parts = time.trim().replace(/\s+onwards$/i, '').split(/\s*[–—-]\s*/);
  const minutes = parts.map(part => {
    const parsed = part.match(clock);
    if (!parsed) return NaN;
    return ((Number(parsed[1]) % 12) + (parsed[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(parsed[2]);
  });
  const [start, end] = minutes;
  // The published reference collections are daytime schedules, with a dinner entry in the evening.
  if (minutes.length > 2 || minutes.some(value => !Number.isFinite(value) || value < 6 * 60)
    || (end !== undefined && end <= start)) {
    issues.push(`${location}: impossible daytime session time "${time}"`);
  }
}

function validateSessions() {
  for (const [day, sessions] of [['DAY_1_PROGRAMME', DAY_1_PROGRAMME], ['DAY_2_PROGRAMME', DAY_2_PROGRAMME]] as const) {
    for (const session of sessions) {
      checkSessionTime(session.time, `${day}/${session.id}`);
      for (const talk of session.talks ?? []) {
        if (talk.timeOverride) {
          checkSessionTime(talk.timeOverride, `${day}/${session.id}/${talk.code ?? talk.title}`);
        }
      }
    }
  }
  for (const track of WORKSHOPS_2026) {
    checkSessionTime(track.timeWindow, `WORKSHOPS_2026/${track.id}`);
    for (const segment of track.segments) checkSessionTime(segment.time, `WORKSHOPS_2026/${track.id}/${segment.title}`);
  }
}

const files = sourceFiles(join(root, 'src'));
const programme = ts.createProgram(files.filter(file => /\.tsx?$/.test(file)), {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  skipLibCheck: true,
});
const checker = programme.getTypeChecker();
const registry = CONTENT_REGISTRY as Record<string, Partial<ContentMeta> | undefined>;
const declaredCollections = new Set<string>(CONTENT_COLLECTIONS);
const exportedCollections = new Set<string>();
const routes = new Map<string, string>();
const viewPaths = new Map<string, string>();
const routeMaps = { PATH_TO_VIEW: routes, VIEW_TO_PATH: viewPaths };

function checkTemplate(node: ts.TemplateExpression, location: string) {
  let paths = [node.head.text];
  for (const span of node.templateSpans) {
    const type = checker.getTypeAtLocation(span.expression);
    const variants = type.isUnion() ? type.types : [type];
    const values = variants.flatMap(variant => variant.isLiteral() ? [variant.value] : []);
    if (values.length !== variants.length) {
      issues.push(`${location}: cannot resolve media path template ${node.getText()}`);
      return;
    }
    paths = paths.flatMap(prefix => values.map(value => `${prefix}${value}${span.literal.text}`));
  }
  for (const value of paths) recordLink(value, location);
}

function inspectSource(source: ts.SourceFile) {
  const filename = relative(root, source.fileName).replaceAll('\\', '/');
  const isContent = contentFiles.some(file => filename === `src/data/${file}`);
  if (isContent) {
    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement) || !statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name) || !declaration.initializer) continue;
        // The countdown timestamp and formatting functions are derived utilities.
        if (declaration.name.text === 'MEETING_START_ISO' || ts.isArrowFunction(declaration.initializer)) continue;
        exportedCollections.add(declaration.name.text);
      }
    }
  }

  const visit = (node: ts.Node) => {
    const location = () => `${filename}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`;
    if (ts.isVariableDeclaration(node) && filename === 'src/App.tsx' && ts.isIdentifier(node.name)
      && Object.hasOwn(routeMaps, node.name.text) && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
      const map = routeMaps[node.name.text as keyof typeof routeMaps];
      for (const prop of node.initializer.properties) {
        if (!ts.isPropertyAssignment(prop) || !ts.isStringLiteral(prop.initializer)) continue;
        const name = propertyName(prop.name);
        if (name) map.set(name, prop.initializer.text);
      }
    }
    if (ts.isStringLiteralLike(node)) {
      const parent = node.parent;
      const attribute = ts.isJsxExpression(parent) ? parent.parent : parent;
      const name = ts.isJsxAttribute(attribute) ? attribute.name.getText(source)
        : ts.isPropertyAssignment(parent) ? propertyName(parent.name) : undefined;
      const linkParent = ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.PlusToken
        && parent.right === node ? parent.parent : undefined;
      const linkAttribute = linkParent && ts.isJsxExpression(linkParent) ? linkParent.parent : linkParent;
      const composedLinkName = linkAttribute && ts.isJsxAttribute(linkAttribute) ? linkAttribute.name.getText(source)
        : linkParent && ts.isPropertyAssignment(linkParent) ? propertyName(linkParent.name) : undefined;
      const isComposedInternalLink = composedLinkName !== undefined
        && ['href', 'url', 'pdfUrl', 'to'].includes(composedLinkName)
        && node.text.startsWith('/');
      recordLink(node.text, location(), isComposedInternalLink || (name !== undefined && ['href', 'url', 'pdfUrl', 'to'].includes(name)));
      if (name && deadlineField.test(name) && /^src\/(?:data|config)\//.test(filename)) checkDeadline(node.text, location());
      if (ts.isCallExpression(parent) && ts.isIdentifier(parent.expression)
        && parent.expression.text === 'onNavigate' && parent.arguments[0] === node) {
        navigation.set(node.text, location());
      }
    }
    if (ts.isTemplateExpression(node) && /^\/(?:images|video)\//.test(node.head.text)) checkTemplate(node, location());
    ts.forEachChild(node, visit);
  };
  visit(source);
}

function validateRegistry() {
  for (const collection of new Set([...declaredCollections, ...exportedCollections, ...Object.keys(registry)])) {
    if (!declaredCollections.has(collection)) issues.push(`Registry: ${collection} is missing from CONTENT_COLLECTIONS`);
    if (!exportedCollections.has(collection)) issues.push(`Registry: ${collection} has no content export`);
    const meta = registry[collection];
    if (!meta?.approval || !validApprovals.has(meta.approval)) issues.push(`Registry: ${collection} has no valid approval state`);
    if (!meta?.source?.trim() || (meta.edition !== '2027' && meta.edition !== '2026-reference')) {
      issues.push(`Registry: ${collection} requires a source and valid edition`);
    }
  }
}

function validateHtml(html: string) {
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '';
  const description = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .find(([tag]) => /\bname=["']description["']/i.test(tag))?.[0].match(/\bcontent=["']([^"']*)["']/i)?.[1] ?? '';
  const year = EVENT_FACTS.meetingDates.slice(-4);
  const expectedDates = new Set<string>([EVENT_FACTS.meetingDates, EVENT_FACTS.petDates]);
  const explicitDate = /\b(?:\d{1,2}(?:[–—-]\d{1,2})?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:[–—-]\d{1,2})?,?\s+20\d{2})\b/gi;
  const titleDates = title.match(explicitDate) ?? [];
  const ranges = description.match(/\b\d{1,2}–\d{1,2} [A-Za-z]+ \d{4}\b/g) ?? [];
  if ((title.match(/\b20\d{2}\b/g) ?? []).join() !== year
    || titleDates.some(value => !expectedDates.has(value))
    || (description.match(/\b20\d{2}\b/g) ?? []).some(value => value !== year)
    || ranges.sort().join() !== [EVENT_FACTS.meetingDates, EVENT_FACTS.petDates].sort().join()) {
    issues.push('index.html: title or description dates do not match EVENT_FACTS');
  }
  for (const [, attribute, value] of html.matchAll(/\b(href|src)=["']([^"']+)["']/gi)) {
    recordLink(value, 'index.html', attribute.toLowerCase() === 'href');
  }
}

function validateRoutesAndAssets() {
  for (const [route, view] of routes) {
    if (viewPaths.get(view) !== route) issues.push(`src/App.tsx: inconsistent route ${route} for ${view}`);
  }
  for (const [view, route] of viewPaths) {
    if (routes.get(route) !== view) issues.push(`src/App.tsx: inconsistent route ${route} for ${view}`);
  }
  for (const [view, location] of navigation) {
    if (!viewPaths.has(view)) issues.push(`${location}: no route for view "${view}"`);
  }
  for (const [href, location] of internalLinks) {
    if (!routes.has(href.replace(/\/+$/, '') || '/') && !pathExists(href)) issues.push(`${location}: broken internal link ${href}`);
  }
  for (const [asset, location] of assets) {
    if (!pathExists(asset)) issues.push(`${location}: missing public asset ${asset}`);
  }
}

for (const file of files) {
  const source = programme.getSourceFile(file);
  if (source) inspectSource(source);
  else if (file.endsWith('.css')) {
    for (const [, value] of readFileSync(file, 'utf8').matchAll(/\burl\(\s*["']?([^"'\s)]+)["']?\s*\)/gi)) {
      recordLink(value, relative(root, file));
    }
  }
}
validateRegistry();
validateSessions();
validateHtml(readFileSync(join(root, 'index.html'), 'utf8'));
validateRoutesAndAssets();

console.log(`Checked ${exportedCollections.size} collections, ${routes.size} routes and ${assets.size} media paths.`);
console.log(`External link inventory (${externalLinks.size})`);
for (const link of [...externalLinks].sort()) console.log(`  ${link}`);
if (issues.length) {
  for (const issue of issues) console.error(issue);
  process.exitCode = 1;
} else {
  console.log('Content validation passed.');
}
