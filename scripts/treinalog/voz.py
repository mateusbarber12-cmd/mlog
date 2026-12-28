# Gera a narração: python3 voz.py [curso]. Precisa de sherpa-onnx 1.13, soundfile e da voz livre pt_BR-faber-medium (Piper, dados CC0).
# Ajuste as pastas abaixo antes de usar.
import sherpa_onnx,soundfile as sf,json,re,numpy as np,sys
R=json.load(open('src/lib/roteiros.json'))
d='vits-piper-pt_BR-faber-medium/'
s=sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=d+'pt_BR-faber-medium.onnx',tokens=d+'tokens.txt',data_dir=d+'espeak-ng-data',length_scale=1.12),num_threads=3)))
SAY=[('SAMU, 192','samu, um nove dois'),('TreinaLog','Treina lógui'),('Mlog','M log'),('gov.br/nfse','góvi ponto bê-érre barra êne-éfe-ésse-é'),('gov.br','gôvi ponto bê érre'),('CNPJ','cê êne pê jóta'),('CT-e','cê tê é'),('PDF','pê dê éfe'),('MEI','mei'),('1,6 mm','um vírgula seis milímetro'),('5h30','cinco horas e meia'),('30 minutos','trinta minutos')]
SR=22050
for c in (sys.argv[1:] or R):
    out=[];T=0;tm=[]
    def add(a): 
        global T
        out.append(a);T+=len(a)/SR
    for sc in R[c]['scenes']:
        st=T;ls=[];add(np.zeros(int(.35*SR),np.float32))
        for l in sc['lines']:
            t=l
            for a,b in SAY:t=t.replace(a,b)
            a=np.array(s.generate(t,speed=1.0).samples,np.float32);ls.append(round(T,3));add(a);add(np.zeros(int(.28*SR),np.float32))
        if sc['kind']=='end':add(np.zeros(int(1.6*SR),np.float32))
        tm.append({'start':round(st,3),'end':round(T,3),'lines':ls})
    a=np.concatenate(out);sf.write(f'out/{c}.wav',a,SR);json.dump(tm,open(f'out/{c}.json','w'));print(c,round(T,1))
