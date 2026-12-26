import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Send } from 'lucide-react';

import { useMotionPaused } from './MotionToggle';

const ON_BREAK = 'Unnikkuttan is taking a short break. The guide can still help you.';
/** Why a connected call failed. The codes match SPENT in api/voice.ts. */
const callFailure = (error?: { code?: string | null; type?: string | null } | null) =>
  /(spend|usage)_limit_exceeded|credit_balance_exhausted|insufficient_quota/.test(`${error?.code} ${error?.type}`)
    ? ON_BREAK : 'Voice service unavailable. Try again or use the guide.';

type Line = { id: string; speaker: string; text: string };
type Call = {
  peer: RTCPeerConnection;
  events: RTCDataChannel;
  abort: AbortController;
  mic?: MediaStream;
  timer?: number;
  meter?: AudioContext;
  frame?: number;
};

export function VoiceChat() {
  const call = useRef<Call | null>(null);
  const output = useRef<HTMLAudioElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [message, setMessage] = useState('');
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');

  const paused = useMotionPaused();
  const wave = useRef<HTMLDivElement>(null);
  const [activity, setActivity] = useState<'listening' | 'thinking' | 'speaking' | 'happy'>('happy');
  const pending = useRef<AbortController | null>(null);
  const [waiting, setWaiting] = useState(false);

  async function sendText(question: string) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const id = String(Date.now());
    const messages = lines.slice(-8).map(line => ({
      role: line.speaker === 'You' ? 'user' : 'assistant',
      content: line.text.slice(0, line.speaker === 'You' ? 500 : 2400),
    }));
    messages.push({ role: 'user', content: question });
    addLine({ id, speaker: 'You', text: question });
    setWaiting(true);
    setMessage('Unnikkuttan is typing…');
    setText('');
    try {
      const response = await fetch('/api/voice', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }), signal: controller.signal,
      });
      if (!response.ok) {
        setMessage(response.status === 429 ? 'Please wait a minute before trying again.' :
          response.status === 503 ? ON_BREAK :
            'Unable to get a reply. Please try again.');
        return;
      }
      const { reply } = await response.json();
      if (typeof reply !== 'string' || !reply.trim()) throw new Error();
      addLine({ id: id + '-reply', speaker: 'Unnikkuttan', text: reply });
      setMessage('Ask a follow-up or start a voice chat.');
    } catch {
      if (!controller.signal.aborted) setMessage('Could not connect. Please try again.');
    } finally {
      pending.current = null;
      setWaiting(false);
    }
  }

  function disconnect() {
    pending.current?.abort();
    const current = call.current;
    if (!current) return;
    call.current = null;
    clearTimeout(current.timer);
    current.abort.abort();
    if (current.frame) cancelAnimationFrame(current.frame);
    void current.meter?.close();
    current.mic?.getTracks().forEach(track => track.stop());
    current.events.close();
    current.peer.close();
    if (output.current) output.current.srcObject = null;
  }
  useEffect(() => {
    const dialog = output.current?.closest('dialog');
    dialog?.addEventListener('unni-dismiss', disconnect);
    window.addEventListener('pagehide', disconnect);
    return () => { dialog?.removeEventListener('unni-dismiss', disconnect); window.removeEventListener('pagehide', disconnect); disconnect(); };
  }, []);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [lines]);

  function stop(reason: string) {
    disconnect();
    setPhase('idle');
    setActivity('happy');
    setBlocked(false);
    setMuted(false);
    setMessage(reason);
  }
  function addLine(line: Line) {
    setLines(prev => [...prev.filter(item => item.id !== line.id), line].slice(-24));
  }
  async function start() {
    if (call.current) return;
    if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
      setMessage('Open the site over HTTPS in a browser with microphone support.');
      return;
    }
    const peer = new RTCPeerConnection();
    const events = peer.createDataChannel('oai-events');
    const session: Call = { peer, events, abort: new AbortController() };
    call.current = session;
    const active = () => call.current === session;
    setPhase('connecting');
    if (!paused && window.AudioContext) {
      try { session.meter = new AudioContext(); } catch { /* Audio metering is optional. */ }
    }
    setMessage('Allow microphone access to talk to Unnikkuttan.');

    session.timer = window.setTimeout(() => stop('Connection timed out. Please try again.'), 35000);
    peer.ontrack = e => {
      const audio = output.current;
      if (!audio || !active()) return;
      audio.srcObject = e.streams[0] || new MediaStream([e.track]);
      void audio.play().catch(() => { if (active()) setBlocked(true); });
    };
    peer.onconnectionstatechange = () => {
      if (active() && ['failed', 'closed', 'disconnected'].includes(peer.connectionState)) stop('Connection lost. Start a new call.');
    };
    events.onclose = () => { if (active()) stop('Call ended.'); };
    events.onopen = () => {
      if (!active()) return;
      clearTimeout(session.timer);
      session.timer = window.setTimeout(() => stop('Five-minute call finished. You can start another call.'), 300000);
      setPhase('live');
      setActivity('listening');
      setMessage('Connected. Ask a question.');
    };
    events.onmessage = e => {
      if (!active()) return;
      const event = JSON.parse(e.data);
      switch (event.type) {
        case 'input_audio_buffer.speech_started': setActivity('listening'); setMessage('Listening…'); break;
        case 'input_audio_buffer.speech_stopped': setActivity('thinking'); setMessage('Thinking…'); break;
        case 'output_audio_buffer.started': setActivity('speaking'); setMessage('Unnikkuttan is speaking'); break;
        case 'output_audio_buffer.stopped':
        case 'output_audio_buffer.cleared': setActivity('listening'); setMessage('Ready for your next question.'); break;
        case 'conversation.item.input_audio_transcription.completed':
        case 'response.output_audio_transcript.done':
          if (event.transcript) addLine({ id: event.item_id, speaker: event.type.startsWith('response') ? 'Unnikkuttan' : 'You', text: event.transcript });
          break;
        case 'response.done':
          if (event.response?.status === 'failed') stop(callFailure(event.response.status_details?.error));
          break;
        case 'error': stop(callFailure(event.error)); break;
      }
    };
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!active()) { mic.getTracks().forEach(track => track.stop()); return; }
      session.mic = mic;
      if (session.meter) {
        const analyser = session.meter.createAnalyser();
        analyser.fftSize = 256;
        session.meter.createMediaStreamSource(mic).connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);
        const draw = () => {
          if (!active()) return;
          if (wave.current) {
            analyser.getByteFrequencyData(bins);
            const bars = wave.current.children;
            for (let i = 0; i < bars.length; i++) {
              const strength = bins[Math.abs(i - 24)] / 255;
              (bars[i] as HTMLElement).style.height = (3 + 33 * strength) + 'px';
            }
          }
          session.frame = requestAnimationFrame(draw);
        };
        draw();
      }
      const track = mic.getAudioTracks()[0];
      track.onended = () => { if (active()) stop('Microphone disconnected.'); };
      peer.addTrack(track, mic);
      setMessage('Connecting to Unnikkuttan…');
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      if (!active()) return;
      const response = await fetch('/api/voice', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sdp: offer.sdp }), signal: session.abort.signal,
      });
      if (!active()) return;
      if (!response.ok) {
        stop(response.status === 503 ? ON_BREAK :
          response.status === 429 ? 'Voice limit reached. Please wait a minute.' : 'Unable to start voice chat. Please try again later.');
        return;
      }
      await peer.setRemoteDescription({ type: 'answer', sdp: await response.text() });
    } catch (error) {
      if (active()) stop(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Microphone permission is off. Allow it in browser settings to start a call.'
        : 'Could not connect. Check your microphone and network, then try again.');
    }
  }

  const reaction = waiting || phase === 'connecting' ? 'thinking'
    : muted && activity === 'listening' ? 'happy' : activity;
  return <section className="unni-voice" aria-label="Chat with Unnikkuttan" data-reaction={reaction}>
    <audio ref={output} autoPlay />
    <div className="voice-log" role="log" ref={log} data-lenis-prevent="">
      <p>Welcome! How may I assist you today?</p>
      {lines.map(line => <p key={line.id} data-speaker={line.speaker}><strong>{line.speaker}: </strong>{line.text}</p>)}
      {waiting && <p className="unni-typing" aria-hidden="true"><i /><i /><i /></p>}
    </div>
    {!lines.length && phase === 'idle' && <div className="unni-topics">
      {['Conference dates', 'Registration', 'Abstract guidelines', 'Venue & Travel'].map(topic =>
        <button type="button" key={topic} onClick={() => void sendText(topic)}>{topic}</button>)}
    </div>}
    {phase === 'live' && !paused && !muted && <div className="unni-waveform" ref={wave} aria-hidden="true">
      {Array.from({ length: 49 }, (_, i) => <i key={i} />)}
    </div>}
    <span role="status">{muted && activity !== 'speaking' ? 'Microphone muted' : message}</span>
    {blocked && <button onClick={() => void output.current?.play().then(() => setBlocked(false)).catch(() => setBlocked(true))}>Enable sound</button>}
    <div className="voice-controls">
    <div className="voice-buttons">
      {phase === 'idle' ? <button type="button" disabled={waiting} title="Start voice chat" aria-label="Start voice chat" onClick={start}><Mic size={21} /></button> :
        <>
          {phase === 'live' && <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} title={muted ? 'Unmute' : 'Mute'} aria-pressed={muted} onClick={() => {
            call.current?.mic?.getAudioTracks().forEach(track => { track.enabled = muted; });
            setMuted(!muted);
          }}>{muted ? <MicOff /> : <Mic />}</button>}
          <button type="button" className="voice-end" aria-label={phase === 'connecting' ? 'Cancel' : 'End call'} title="End call" onClick={() => stop('Call ended.')}><PhoneOff size={19} /></button>
        </>}
    </div>
    {phase !== 'connecting' && <form onSubmit={e => {
      e.preventDefault();
      if (!text.trim() || waiting) return;
      if (phase === 'idle') {
        void sendText(text.trim());
        return;
      }
      const channel = call.current?.events;
      if (!text.trim() || channel?.readyState !== 'open') return;
      channel.send(JSON.stringify({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: text.trim() }] } }));
      channel.send(JSON.stringify({ type: 'response.create' }));
      setActivity('thinking');
      setMessage('Thinking…');
      addLine({ id: String(Date.now()), speaker: 'You', text });
      setText('');
    }}>
      <input aria-label="Message Unnikkuttan" placeholder="Ask Unnikkuttan anything…" value={text} maxLength={500} onChange={e => setText(e.target.value)} />
      <button type="submit" aria-label="Send message" disabled={waiting || !text.trim()}><Send size={18} /></button>
    </form>}
    </div>
    <small>OpenAI processes messages and call audio. Leave out patient details and private codes.</small>
  </section>;
}
