import { analyzer, compare } from './pitch.js';
import { voices, showAccents } from './sentence.js';
import { draw, drawStandard } from './graph.js';

const hints = {
  Free: 'Record at your own pace.',
  Guided: 'Follow the marker after the countdown.',
  Shadow: 'Use headphones and speak along. Playback may reach the mic, so Shadow is unscored.',
};

export function openPronunciation(root) {
  const [listen,record,replay] = root.querySelectorAll('.voice-actions button');
  const [selector,speed,mode] = root.querySelectorAll('select');
  const phrases = root.querySelectorAll('.pitch-phrases button');
  const status = root.querySelector('[role=status]');
  const [standard,canvas] = root.querySelectorAll('canvas');
  const context = new AudioContext();
  const audio = new Audio();
  audio.preload = 'auto';
  const rate = () => Number(speed.value);
  const say = text => { status.textContent = text; };
  let voice, reference, take, player, stream, input, capture, timer, animation;
  let worklet, session, marker, result = {}, closed = false, busy = false, generation = 0;
  let stop = null;
  root.hidden = false;
  showAccents(root.querySelector('.accent-patterns'));
  const render = () => { if (reference) draw(canvas,voice,reference,result,marker); };
  const observer = new ResizeObserver(() => { drawStandard(standard); render(); });
  observer.observe(standard);
  observer.observe(canvas);

  function controls() {
    record.disabled = !reference || (busy && !stop);
    record.textContent = stop ? 'Stop' : 'Record';
    record.classList.toggle('active',!!stop);
    listen.disabled = !reference || busy;
    replay.disabled = busy || !take;
    for (const button of phrases) button.disabled = listen.disabled;
    for (const menu of [selector,speed,mode]) menu.disabled = busy;
  }
  function halt() {
    cancelAnimationFrame(animation);
    player?.stop();
    player = null;
    audio.pause();
    listen.textContent = 'Listen';
    marker = null;
    render();
  }
  function release() {
    clearTimeout(timer);
    stream?.getTracks().forEach(track => track.stop());
    input?.disconnect();
    if (capture) {
      capture.port.onmessage = null;
      capture.disconnect();
    }
    if (session) navigator.audioSession.type = session;
    session = stream = input = capture = stop = null;
    busy = false;
    halt();
    controls();
  }
  async function load() {
    const id = ++generation;
    halt();
    reference = null;
    result = {};
    canvas.width = 0;
    controls();
    say('Loading reference…');
    voice = voices[selector.value];
    try {
      const response = await fetch(new URL(selector.value+'.wav',import.meta.url));
      const data = await response.arrayBuffer();
      const buffer = await context.decodeAudioData(data.slice(0));
      if (closed || id !== generation) return;
      URL.revokeObjectURL(audio.src);
      audio.src = URL.createObjectURL(new Blob([data],{type:'audio/wav'}));
      audio.load();
      reference = analyzer(buffer.sampleRate,true)(buffer.getChannelData(0));
      say(hints[mode.value]);
      render();
      controls();
    } catch {
      if (id === generation) say('Reference unavailable. Try another voice.');
    }
  }
  selector.onchange = load;
  mode.onchange = speed.onchange = () => {
    halt();
    result = {};
    render();
    say(hints[mode.value]);
  };
  function playAt(seconds) {
    audio.currentTime = seconds;
    audio.preservesPitch = true;
    if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
    audio.playbackRate = rate();
    return audio.play();
  }
  function listenTo(part) {
    if (busy || !reference) return;
    halt();
    if (part == null) canvas.parentElement.scrollIntoView({block:'nearest'});
    const [from,to] = part == null ? [0,Infinity] : voice.phrases[part];
    listen.textContent = 'Stop';
    playAt(from).catch(error => {
      if (!closed && error.name !== 'AbortError') {
        halt();
        say('Playback interrupted. Tap Listen to retry.');
      }
    });
    function follow() {
      if (audio.ended || audio.currentTime >= to) return halt();
      marker = audio.currentTime;
      render();
      animation = requestAnimationFrame(follow);
    }
    follow();
  }
  listen.onclick = () => audio.paused ? listenTo() : halt();
  phrases.forEach((button,i) => { button.onclick = () => listenTo(i); });
  canvas.onclick = e => {
    const column = (e.offsetX/e.currentTarget.clientWidth-.1)/.08;
    listenTo(column < 3 ? 0 : column < 7 ? 1 : 2);
  };
  standard.onclick = canvas.onclick;
  replay.onclick = async () => {
    halt();
    await context.resume();
    if (closed || busy || !take) return;
    player = context.createBufferSource();
    player.buffer = take;
    player.connect(context.destination);
    player.start();
  };

  function finalize(points, scale, shadow) {
    const first = reference.findIndex(p=>p!=null);
    const ref = reference.slice(first,reference.findLastIndex(p=>p!=null)+1);
    const speech = points.slice(points.findIndex(p=>p!=null),points.findLastIndex(p=>p!=null)+1);
    // Free permits both normal speech and the slower pace just heard.
    const tempo = mode.value === 'Free' && speech.length > ref.length*1.9 ? rate() : scale;
    const match = compare(ref,speech,tempo);
    if (match.score == null) {
      say('Try again with the full sentence in a quiet place.');
      return;
    }
    const time = i => .0225+(first+i)*.015;
    result = {line: match.line, time, differences: match.differences.map(pair=>pair.map(time))};
    say(shadow ? 'Shadow replay ready. Possible reference bleed makes scoring unreliable.'
      : 'Pitch similarity to recording · '+match.score+'%');
  }

  async function start() {
    halt();
    if (canvas.getBoundingClientRect().bottom > innerHeight) {
      canvas.parentElement.scrollIntoView({block:'nearest'});
    }
    const shadow = mode.value === 'Shadow';
    const guided = mode.value !== 'Free';
    const scale = guided ? rate() : 1;
    busy = true;
    controls();
    say('Waiting for microphone…');
    try {
      if (shadow) {
        if (navigator.audioSession) {
          session = navigator.audioSession.type;
          navigator.audioSession.type = 'play-and-record';
        }
        // Unlock this element during the tap, before the countdown on iOS.
        audio.muted = true;
        audio.play().catch(()=>{});
        audio.pause();
        audio.muted = false;
      }
      await context.resume();
      if (closed) return;
      worklet ??= context.audioWorklet.addModule(new URL('./capture.js',import.meta.url));
      await worklet;
      if (closed) return;
      stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
      if (closed || document.hidden) {
        stream.getTracks().forEach(track=>track.stop());
        if (!closed) { release(); say(hints[mode.value]); }
        return;
      }
      input = context.createMediaStreamSource(stream);
      capture = new AudioWorkletNode(context,'practice-capture');
      const hz = context.sampleRate;
      const samples = new Float32Array(hz*8);
      const analyze = analyzer(hz,true);
      let count = 0, last = 0, started = false;
      result = {};
      render();
      function finish() {
        if (stop !== finish) return;
        release();
        if (!started) { say(hints[mode.value]); return; }
        if (count) {
          take = context.createBuffer(1,count,hz);
          take.copyToChannel(samples.subarray(0,count),0);
        }
        finalize(analyze(samples.subarray(0,count)),scale,shadow);
        render();
        controls();
      }
      stop = finish;
      controls();
      const ready = context.currentTime+(guided ? 3 : 0);
      function tick() {
        if (stop !== finish) return;
        const remaining = ready-context.currentTime;
        if (remaining > 0) {
          const text = 'Get ready · '+Math.ceil(remaining);
          if (status.textContent !== text) say(text);
        } else {
          if (!started) {
            started = true;
            take = null;
            say('Recording… Tap Stop to finish.');
            if (shadow) playAt(0).catch(() => {
              if (stop === finish) { release(); say('Playback interrupted. Try again.'); }
            });
          }
          if (guided) {
            marker = shadow ? audio.currentTime : -remaining*scale;
            if (shadow ? audio.ended : marker >= voice.end) return finish();
            render();
          }
        }
        if (guided) animation = requestAnimationFrame(tick);
      }
      capture.port.onmessage = ({data}) => {
        if (!started || stop !== finish) return;
        if (count+data.length > samples.length) return finish();
        samples.set(data,count);
        count += data.length;
        if (count-last < hz*.05) return;
        last = count;
        const line = analyze(samples.subarray(0,count));
        const offset = guided ? 0 : Math.max(0,line.findIndex(p=>p!=null)-6);
        const liveScale = guided ? scale : Math.min(1,voice.end/((line.length-offset)*.015+.0225));
        result = {line:line.slice(offset),time:i=>(.0225+i*.015)*liveScale};
        render();
      };
      input.connect(capture);
      capture.connect(context.destination);
      timer = setTimeout(finish,guided ? 11500 : 8000);
      tick();
    } catch {
      if (closed) return;
      worklet = null;
      release();
      if (!closed) say('Check microphone permissions and try again over HTTPS.');
    }
  }
  record.onclick = () => stop ? stop() : start();
  function interrupt() {
    if (!document.hidden) return;
    if (stop) stop();
    else halt();
  }
  document.addEventListener('visibilitychange',interrupt);
  load();
  return () => {
    closed = true;
    generation++;
    release();
    URL.revokeObjectURL(audio.src);
    audio.removeAttribute('src');
    audio.load();
    context.close();
    observer.disconnect();
    document.removeEventListener('visibilitychange',interrupt);
    for (const element of [listen,record,replay,standard,canvas,...phrases]) element.onclick = null;
    selector.onchange = mode.onchange = speed.onchange = null;
    take = null;
    canvas.width = 0;
    root.hidden = true;
  };
}
