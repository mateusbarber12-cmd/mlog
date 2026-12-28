# Gera a narração: python3 scripts/treinalog/voz.py <pasta do modelo> <pasta de saída> [curso-aula ...]
# Precisa de sherpa-onnx 1.13, soundfile e do modelo Supertonic 3 (licença MIT). Voz feminina F3.
import json, sys
import numpy as np, sherpa_onnx as so, soundfile as sf
m, out, only = sys.argv[1].rstrip('/') + '/', sys.argv[2], sys.argv[3:]
R = json.load(open('src/lib/roteiros.json'))
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(supertonic=so.OfflineTtsSupertonicModelConfig(
    duration_predictor=m + 'duration_predictor.int8.onnx', text_encoder=m + 'text_encoder.int8.onnx', vector_estimator=m + 'vector_estimator.int8.onnx',
    vocoder=m + 'vocoder.int8.onnx', tts_json=m + 'tts.json', unicode_indexer=m + 'unicode_indexer.bin', voice_style=m + 'voice.bin'), num_threads=1)))
cfg = so.GenerationConfig(); cfg.sid = 2; cfg.speed = 1.0; cfg.num_steps = 16; cfg.extra = {'lang': 'pt'}
# Como a voz deve ler siglas e endereços.
SAY = [('SAMU, 192', 'samu, um nove dois'), ('Mlog', 'eme lógui'), ('gov.br/nfse', 'góvi ponto bê érre, barra, êne éfe ésse é'), ('gov.br', 'góvi ponto bê érre'), ('CNPJ', 'cê êne pê jota'), ('CT-e', 'cê tê é'), ('PDF', 'pê dê éfe'), ('MEI', 'mêi'), ('Pix', 'pics')]
SR = 44100
gap = lambda s: np.zeros(int(s * SR), np.float32)
for c in R:
    for l in R[c]['lessons']:
        name = f"{c}-{l['id']}"
        if only and name not in only: continue
        parts, t, times = [], 0.0, []
        def add(a):
            global t
            parts.append(a); t += len(a) / SR
        for s in l['scenes']:
            start, lines = t, []; add(gap(.35))
            for x in s['lines']:
                for a, b in SAY: x = x.replace(a, b)
                a = np.array(tts.generate(x, cfg).samples, np.float32); on = np.flatnonzero(np.abs(a) > .01)
                a = a[max(0, on[0] - SR // 20):on[-1] + SR // 10]
                lines.append(round(t, 3)); add(a); add(gap(.3))
            if s['kind'] == 'end': add(gap(1.4))
            times.append({'start': round(start, 3), 'end': round(t, 3), 'lines': lines})
        sf.write(f'{out}/{name}.wav', np.concatenate(parts), SR); json.dump(times, open(f'{out}/{name}.json', 'w')); print(name, round(t, 1), flush=True)
