"""Records the story's spoken lines into public/assets/audio/voices/. Lines already recorded are left alone.

Free, on this computer (needs kokoro-onnx, its two model files, and ffmpeg):
  python tools/make_voices.py --kokoro FOLDER --ffmpeg PATH
ElevenLabs (sends the lines to elevenlabs.io and uses your credits). Put your key in the file .env.voices, which is never
published, as one line: ELEVENLABS_API_KEY=...
  python tools/make_voices.py --eleven --list                  the voices in your account
  python tools/make_voices.py --eleven --ffmpeg PATH --redo    record, using the ELEVEN names below
Add --only marlo for one character, --redo to record again."""
import argparse, json, pathlib, subprocess, sys, tempfile, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'public/assets/audio'
# character: (Kokoro voice, speed)
KOKORO = {'driverA': ('am_michael', 1.0), 'driverB': ('af_heart', 1.02), 'marlo': ('am_puck', 1.04), 'dock': ('bm_lewis', 1.02), 'static': ('am_liam', 1.1),
          'sister': ('af_nicole', 1.0), 'dust': ('af_kore', 0.95), 'rourke': ('am_onyx', 0.94), 'vesper': ('bf_emma', 0.94), 'vesperFace': ('bf_emma', 0.9)}
# character: a voice's name or id from --list. Fill in before using --eleven.
ELEVEN = {'driverA': '', 'driverB': '', 'marlo': '', 'dock': '', 'static': '', 'sister': '', 'dust': '', 'rourke': '', 'vesper': '', 'vesperFace': ''}
ELEVEN_MODEL = 'eleven_multilingual_v2'
a = argparse.ArgumentParser(); a.add_argument('--kokoro'); a.add_argument('--ffmpeg', default='ffmpeg'); a.add_argument('--eleven', action='store_true'); a.add_argument('--list', action='store_true'); a.add_argument('--redo', action='store_true'); a.add_argument('--only'); a = a.parse_args()

def api(path, body=None):
    key = next((l.split('=', 1)[1].strip() for l in (ROOT / '.env.voices').read_text().splitlines() if l.startswith('ELEVENLABS_API_KEY=')), '')
    r = urllib.request.Request('https://api.elevenlabs.io/v1/' + path, data=body and json.dumps(body).encode(), headers={'xi-api-key': key, 'Content-Type': 'application/json'})
    try: return urllib.request.urlopen(r, timeout=90).read()
    except urllib.error.HTTPError as e: sys.exit(f'ElevenLabs said no ({e.code}): {e.read().decode()[:300]}')

if a.eleven:
    voices = json.loads(api('voices'))['voices']
    if a.list: [print(v['voice_id'], v['name'], v.get('labels')) for v in voices]; sys.exit()
    ids = {k: next((v['voice_id'] for v in voices if n and (v['voice_id'] == n or v['name'].lower().startswith(n.lower()))), None) for k, n in ELEVEN.items()}
    if not all(ids.values()): sys.exit('No voice chosen, or not in your account, for: ' + ', '.join(k for k, v in ids.items() if not v))
elif a.kokoro:
    import soundfile as sf; from kokoro_onnx import Kokoro
    k = Kokoro(f'{a.kokoro}/kokoro-v1.0.onnx', f'{a.kokoro}/voices-v1.0.bin')
else: sys.exit(__doc__)

lines = json.loads(subprocess.run(['node', ROOT / 'tools/voice_lines.mjs'], capture_output=True, text=True, check=True).stdout); (OUT / 'voices').mkdir(exist_ok=True); made = 0
TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse'
with tempfile.TemporaryDirectory() as tmp:
    for l in lines:
        who, out = l['who'], OUT / l['file']
        if (a.only and who != a.only) or (out.exists() and not a.redo): continue
        text = l['text'].replace('’', "'").replace('…', '... ').strip(' .') + ('' if l['text'][-1] in '?!' else '.')
        if a.eleven: raw = f'{tmp}/x.mp3'; pathlib.Path(raw).write_bytes(api(f'text-to-speech/{ids[who]}?output_format=mp3_44100_128', {'text': text, 'model_id': ELEVEN_MODEL}))
        else: raw = f'{tmp}/x.wav'; v, sp = KOKORO[who]; x, sr = k.create(text, voice=v, speed=sp, lang='en-gb' if v[0] == 'b' else 'en-us'); sf.write(raw, x, sr)
        # A phone or police radio, a voice inside a helmet, or as recorded
        tone = 'highpass=f=380,highpass=f=380,lowpass=f=3100,lowpass=f=3100,acompressor=threshold=-22dB:ratio=6:makeup=2' if l.get('how') == 'phone' else 'lowpass=f=2300,equalizer=f=420:t=q:w=1.2:g=4,aecho=0.8:0.5:11:0.22' if who == 'vesper' else 'highpass=f=70'
        subprocess.run([a.ffmpeg, '-y', '-loglevel', 'error', '-i', raw, '-af', f'{TRIM},{tone},loudnorm=I=-17:TP=-1.5:LRA=9', '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', out], check=True); made += 1
keep = {pathlib.Path(l['file']).name for l in lines}; old = [f.name for f in (OUT / 'voices').glob('*.mp3') if f.name not in keep]
print(made, 'recorded,', len(lines), 'lines in all;', 'no longer used: ' + ', '.join(old) if old else 'none left over')
