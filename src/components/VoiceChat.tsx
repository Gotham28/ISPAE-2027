import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Send } from 'lucide-react';

type Line = { id: string; speaker: string; text: string };
type Call = {
  peer: RTCPeerConnection;
  events: RTCDataChannel;
  abort: AbortController;
  mic?: MediaStream;
  timer?: number;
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
    setMessage('Unni is typing…');
    setText('');
    try {
      const response = await fetch('/api/voice', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }), signal: controller.signal,
      });
      if (!response.ok) {
        setMessage(response.status === 429 ? 'Please wait a minute before trying again.' :
          response.status === 503 ? 'Chat is not configured yet. You can still use Guide.' :
            'Unable to get a reply. Please try again.');
        return;
      }
      const { reply } = await response.json();
      if (typeof reply !== 'string' || !reply.trim()) throw new Error();
      addLine({ id: id + '-reply', speaker: 'Unni', text: reply });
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
    current.mic?.getTracks().forEach(track => track.stop());
    current.events.close();
    current.peer.close();
    if (output.current) output.current.srcObject = null;
  }
  useEffect(() => {
    window.addEventListener('pagehide', disconnect);
    return () => { window.removeEventListener('pagehide', disconnect); disconnect(); };
  }, []);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [lines]);

  function stop(reason: string) {
    disconnect();
    setPhase('idle');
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
    setMessage('Allow microphone access to talk to Unni.');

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
      setMessage('Connected. Ask a question.');
    };
    events.onmessage = e => {
      if (!active()) return;
      const event = JSON.parse(e.data);
      switch (event.type) {
        case 'input_audio_buffer.speech_started': setMessage('Listening…'); break;
        case 'input_audio_buffer.speech_stopped': setMessage('Thinking…'); break;
        case 'output_audio_buffer.started': setMessage('Unni is speaking'); break;
        case 'output_audio_buffer.stopped':
        case 'output_audio_buffer.cleared': setMessage('Ready for your next question.'); break;
        case 'conversation.item.input_audio_transcription.completed':
        case 'response.output_audio_transcript.done':
          if (event.transcript) addLine({ id: event.item_id, speaker: event.type.startsWith('response') ? 'Unni' : 'You', text: event.transcript });
          break;
        case 'error': stop('Voice service unavailable. Try again or use the guide.'); break;
      }
    };
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!active()) { mic.getTracks().forEach(track => track.stop()); return; }
      session.mic = mic;
      const track = mic.getAudioTracks()[0];
      track.onended = () => { if (active()) stop('Microphone disconnected.'); };
      peer.addTrack(track, mic);
      setMessage('Connecting to Unni…');
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      if (!active()) return;
      const response = await fetch('/api/voice', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sdp: offer.sdp }), signal: session.abort.signal,
      });
      if (!active()) return;
      if (!response.ok) {
        stop(response.status === 503 ? 'Voice chat is not configured yet. The guide is available.' :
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

  return <section className="unni-voice" aria-label="Chat with Unni">
    <audio ref={output} autoPlay />
    <p>Type a question or start a voice chat with Unni. OpenAI processes your messages and call audio. Please leave out patient details and private codes.</p>
    <div className="voice-log" role="log" ref={log}>
      {lines.map(line => <p key={line.id}><strong>{line.speaker}</strong> {line.text}</p>)}
    </div>
    <p role="status">{message || 'Ask about the meeting, travel or abstracts.'}</p>
    {blocked && <button onClick={() => void output.current?.play().then(() => setBlocked(false)).catch(() => setBlocked(true))}>Enable sound</button>}
    <div className="voice-buttons">
      {phase === 'idle' ? <button type="button" disabled={waiting} className="gold-button" onClick={start}><Mic size={18} /> Start voice chat</button> :
        <>
          {phase === 'live' && <button type="button" aria-pressed={muted} onClick={() => {
            call.current?.mic?.getAudioTracks().forEach(track => { track.enabled = muted; });
            setMuted(!muted);
          }}>{muted ? <MicOff /> : <Mic />}{muted ? 'Unmute' : 'Mute'}</button>}
          <button type="button" className="voice-end" onClick={() => stop('Call ended.')}><PhoneOff />{phase === 'connecting' ? 'Cancel' : 'End call'}</button>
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
      addLine({ id: String(Date.now()), speaker: 'You', text });
      setText('');
    }}>
      <input aria-label="Message Unni" placeholder={phase === 'live' ? 'Or type a question' : 'Type your question…'} value={text} maxLength={500} onChange={e => setText(e.target.value)} />
      <button type="submit" aria-label="Send message" disabled={waiting || !text.trim()}><Send size={18} /></button>
    </form>}
  </section>;
}
