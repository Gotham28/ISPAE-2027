/** Decorative Unni pose for a page hero. Sits in the flow above the heading, so it never covers text. */
export function PageMascot({ pose }: { pose: 'present' | 'namaste' | 'explore' | 'search' | 'laptop' | 'scroll' | 'doctor' }) {
  return <img className="page-mascot" src={`/images/mascot/mascot-${pose}.png`} alt="" aria-hidden="true" data-pose={pose} />;
}
