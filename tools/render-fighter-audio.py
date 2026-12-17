"""Render original mono combat samples. Requires Python's standard library only."""
from array import array
from math import exp, pi, sin, tanh
from pathlib import Path
from random import Random
import sys
import wave
import json

from fighter_foley import make_foley

RATE = 24000
TAU = 2 * pi
DEST = Path(__file__).resolve().parents[1] / 'src/audio/fighters'


def count(seconds):
    return round(seconds * RATE)


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def mix(length, layers):
    out = [0.0] * count(length)
    for start, sample, gain in layers:
        offset = count(start)
        for i, value in enumerate(sample[:len(out) - offset]):
            out[offset + i] += value * gain
    return out


def pluck(note, length, seed, mute=0.0, bend=0.0, drive=3.0):
    """Bright pick into a damped waveguide, soft-clipped amp and small cabinet."""
    rng = Random(seed)
    nominal = RATE / hz(note)
    size = int(nominal) * 3 + 8
    ring = [0.0] * size
    out = []
    cabinet = body = bass = last = 0.0
    reflections = [0.0] * 211
    for n in range(count(length)):
        t = n / RATE
        slide = bend * (1 - exp(-t * 19)) + string_vibrato(t)
        delay = nominal * 2 ** (-slide / 12) - .35
        position = (n - delay) % size
        i = int(position)
        alpha = position - i
        old = (1 - alpha) * ring[i] + alpha * ring[(i + 1) % size]
        kick = (rng.uniform(-1, 1) + .32 * sin(TAU * hz(note) * t)) if n < nominal else 0.0
        damping = .9992 - mute * (.13 if t > .085 else .022)
        ring[n % size] = kick + damping * (.76 * old + .24 * last)
        last = old
        # Pickup position shapes the harmonics. Light asymmetry gives the amp
        # a little even-harmonic warmth as well as the clipped pick attack.
        pickup = old - .43 * ring[(n - max(1, int(delay * .18))) % size]
        amp = tanh(drive * (pickup + kick * .32 + .04)) - tanh(drive * .04)
        cabinet += (amp - cabinet) * .45
        body += (cabinet - body) * .11
        bass += (body - bass) * .017
        pick = rng.uniform(-1, 1) * exp(-t * 230) * .17
        signal = .65 * (cabinet - bass) + .28 * (body - bass) + pick
        reflections[n % len(reflections)] = signal
        room = reflections[(n - 87) % len(reflections)] * .15 - reflections[(n - 181) % len(reflections)] * .09
        out.append((signal + room) * exp(-t * (3 + mute * 4)))
    return out


def string_vibrato(t):
    return .17 * max(0, 1 - exp(-max(0, t - .13) * 8)) * sin(TAU * 5.2 * t)


def chord(note, length, seed, mute=.2, drive=3.2):
    return mix(length, [(i * .008, pluck(note + offset, length, seed+i, mute, drive=drive), gain)
                        for i, (offset, gain) in enumerate(((0, 1), (7, .71), (12, .48)))])


def pulse(length, start, end, fall, brightness=.15):
    phase = 0.0
    out = []
    for n in range(count(length)):
        t = n / RATE
        phase += TAU * (end + (start - end) * exp(-t * 22)) / RATE
        envelope = (1 - exp(-t * 620)) * exp(-t * fall)
        out.append(envelope * (sin(phase) + brightness * sin(phase * 2)))
    return out


def noise(length, seed, decay, brightness):
    rng = Random(seed)
    low = 0.0
    out = []
    for n in range(count(length)):
        x = rng.uniform(-1, 1)
        low += (x - low) * brightness
        out.append((x - low) * exp(-n * decay / RATE))
    return out


def tremor(notes, length, spacing, heavy=False):
    layers = []
    for i, fret in enumerate(notes):
        layers += [(i * spacing, pluck(fret, .16, 33 + i, .75, drive=3.65), .79),
                   (i * spacing, pulse(.12, 125, 84, 25, .5), .21)]
    if heavy:
        layers += [(.092, chord(38, .32, 82, .40, 4.4), .76),
                   (.111, pulse(.30, 145, 70, 12, .55), .34)]
    return mix(length, layers)


def scratch(length, seed, descending=False):
    grain = noise(length, seed, 5, .3)
    out = []
    phase = 0.0
    for n, value in enumerate(grain):
        t = n / RATE
        speed = (8 - 4 * t / length) if descending else (4 + 8 * t / length)
        phase += TAU * speed / RATE
        bump = max(0, sin(phase + .5)) ** 2
        stylus = sin(TAU * ((360 if descending else 240) * t + (-220 if descending else 310) * t*t))
        out.append(bump * (value * .6 + stylus * exp(-t * 5) * .21))
    return out


def output(name, sample, folder=DEST):
    # Remove residual DC and taper both edges before peak-normalizing each clip.
    avg = sum(sample) / len(sample)
    sample = [(s-avg) * min(1, i / 33, (len(sample) - 1 - i) / 150) for i, s in enumerate(sample)]
    peak = max(max(abs(s) for s in sample), .001)
    pcm = array('h', (round(s * 32767 * .88 / peak) for s in sample))
    if sys.byteorder != 'little':
        pcm.byteswap()
    with wave.open(str(folder / (name + '.wav')), 'wb') as file:
        file.setparams((1, 2, RATE, len(pcm), 'NONE', 'not compressed'))
        file.writeframes(pcm.tobytes())


def render():
    DEST.mkdir(parents=True, exist_ok=True)
    samples = {
        'majis-riff': mix(.37, [(0, chord(40, .26, 19, .82), 1), (.092, chord(43, .25, 23, .58), .82)]),
        'majis-power': chord(40, .49, 51, .09, 4.6),
        'majis-low': mix(.43, [(0, chord(38, .25, 11, .7), .72), (.008, pulse(.38, 160, 75, 10, .55), .61)]),
        'majis-solo': mix(.46, [(0, pluck(64, .34, 7, .03, 2.0), .9), (.13, pluck(69, .33, 8, .02, 2.0), .67)]),
        'majis-pick': mix(.29, [(0, pluck(47, .29, 41, .57), 1), (.04, pluck(52, .19, 15, .65), .53)]),
        'majis-slide': mix(.38, [(0, pluck(48, .38, 64, .21, -8), 1), (.012, noise(.22, 45, 14, .25), .15)]),
        'majis-charge': mix(.35, [(0, pluck(52, .35, 77, .03, 4), .62), (.09, pluck(59, .26, 78, .02, 3), .5)]),
        'majis-feedback': mix(.66, [(0, chord(45, .48, 67, .08), .8), (.09, pluck(69, .55, 68, .02, 3), .47)]),
        'majis-quake': mix(.58, [(0, chord(40, .52, 74, .06, 5.5), 1), (.009, pulse(.56, 150, 61, 6, .5), .8)]),
        'majis-quake-hit': mix(.22, [(0, pulse(.22, 128, 61, 16, .61), .95), (0, noise(.17, 79, 27, .27), .25)]),
        'tremor-one': tremor([45], .14, .048),
        'tremor-two': tremor([45, 48], .21, .061),
        'tremor-three': tremor([45, 48, 52], .28, .059),
        'tremor-lock': tremor([45, 48, 55], .43, .061, True),
        'belga-kick': mix(.16, [(0, pulse(.16, 183, 68, 25, .34), 1), (0, noise(.045, 3, 130, .35), .15)]),
        'belga-snare': mix(.12, [(0, pulse(.12, 265, 172, 52, .22), .54), (.003, noise(.11, 5, 37, .55), .6), (.012, noise(.09, 13, 44, .55), .36)]),
        'belga-hat': mix(.055, [(0, noise(.055, 8, 92, .63), 1), (.006, noise(.048, 19, 112, .7), .5)]),
        'belga-rise': scratch(.29, 20),
        'belga-drop': scratch(.22, 21, True),
    }
    samples.update(make_foley(RATE, mix, pluck, pulse))
    # Keep the reviewed dry contact bank when regenerating legacy character Foley.
    bank = DEST.parents[2] / 'production/audio/combat-minimalista/runtime.json'
    protected = set()
    if bank.exists():
        protected = {row['clip'] for row in json.loads(bank.read_text())['outputs']} | {'guard'}
        for name in protected:
            if not (DEST / (name + '.wav')).is_file():
                raise RuntimeError('Run tools/prepare-impact-bank.py first: ' + name)
    library = DEST.parents[1] / 'ui/fighter-audio-library.js'
    names = sorted(set(samples) | protected)
    imports = [f"import clip{i} from '../audio/fighters/{name}.wav';" for i, name in enumerate(names)]
    entries = [f"  '{name}': clip{i}," for i, name in enumerate(names)]
    library.write_text('// Generated by tools/render-fighter-audio.py.\n' + '\n'.join(imports)
                       + '\n\nexport const CLIPS = {\n' + '\n'.join(entries) + '\n};\n')
    for name, sample in samples.items():
        if name not in protected:
            output(name, sample)
    previews = DEST.parents[2] / 'tools/audio-preview-media'
    previews.mkdir(parents=True, exist_ok=True)
    guitar = [(.03, 'majis-riff'), (.63, 'majis-power'), (1.32, 'majis-solo'), (1.99, 'majis-low'),
              (2.73, 'tremor-one'), (3.21, 'tremor-two'), (3.84, 'tremor-lock')]
    output('majis-demonstracao', mix(4.37, [(t, samples[key], .88) for t, key in guitar]), previews)
    groove = []
    elapsed = .06
    for level, tempo in enumerate((82, 96, 112, 128), start=1):
        if level == 4:
            groove.append((elapsed, samples['belga-rise'], .35))
        for bar in range(4):
            groove.append((elapsed, samples['belga-kick' if bar % 2 == 0 else 'belga-snare'], .64))
            groove.append((elapsed + 30 / tempo, samples['belga-hat'], .22 + level * .035))
            elapsed += 60 / tempo
    groove.append((elapsed, samples['belga-drop'], .44))
    output('belga-demonstracao', mix(elapsed + .30, groove), previews)
    print(f'{len(samples)} clips originais, {sum(p.stat().st_size for p in DEST.glob("*.wav")):,} bytes PCM')


if __name__ == '__main__':
    render()
