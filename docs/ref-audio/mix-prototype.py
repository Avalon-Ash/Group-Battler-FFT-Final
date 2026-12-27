# python new.py <bench> <out.wav>：同一份音效清單，換新的混音規則
import json,sys,subprocess,random,numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
SR=44100; name,out=sys.argv[1:3]; d=json.load(open(name+'.json',encoding='utf-8')); T=d['table']; random.seed(133742); buf={}
db=lambda v:20*np.log10(max(1e-9,v)); lin=lambda x:10**(x/20); rms=lambda v:float(np.sqrt(np.mean(v**2)))
def load(f):
    if f not in buf:
        s=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i','../../../../public/'+f,'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32).reshape(-1,2); w=int(.15*SR); p=np.pad(s,((0,max(0,w-len(s))),(0,0))); loud=max(rms(p[i:i+w]) for i in range(0,max(1,len(p)-w+1),w//4)); buf[f]=(s,loud)
    return buf[f]
# 四個層級：目標響度（最響 150 毫秒，dBFS）、同時最多幾個、低切
TIER={'LEAD':(-12,2,30),'HEAVY':(-19,4,60),'MID':(-22,4,160),'LIGHT':(-25,4,220)}; SUB,DUCK,GAP=-14,-9,.8
OF={'ULT_IMPACT':'LEAD','RUMBLE':'LEAD','HIT_HEAVY':'HEAVY','DEATH':'HEAVY','DEATH_FEMALE':'HEAVY','COLLAPSE':'HEAVY','IMPACT_GROUND':'HEAVY','CC_STUN':'MID','SPELL_CAST':'MID','MAGIC_FIRE':'MID','MAGIC_ICE':'MID','MAGIC_HEAL':'LIGHT','HIT_LIGHT':'LIGHT','SLASH':'LIGHT','BOW':'LIGHT'}
ev=[(t,c,x,i,0) for t,c,x,i in d['log'] if not c.startswith('KILL_SPREE')]+[(t,c,.5,1.0,1) for t,_ in d['ults'] for c in ('RUMBLE','ULT_IMPACT')]; ev.sort(); N=int((ev[-1][0]+3)*SR)
L={k:np.zeros((N,2),np.float32) for k in TIER}; act={k:[] for k in TIER}; played=0; lastlead=-9
for t,c,x,i,isU in ev:
    k0=OF[c] if not (c=='RUMBLE' and not isU) else 'HEAVY'; tgt,cap,_=TIER[k0]; act[k0]=[a for a in act[k0] if a>t]
    if len(act[k0])>=cap: continue
    if c=='RUMBLE' and isU: continue
    second=isU and t-lastlead<GAP
    if isU and not second: lastlead=t
    q=T[c]; s,loud=load(random.choice(q['files'])); r=1+random.uniform(-q['jit'],q['jit']); n=int(len(s)/r); j=np.minimum((np.arange(n)*r).astype(int),len(s)-1); s=s[j]
    g=lin(tgt-(6 if second else 0))/max(1e-4,loud)*(1+random.uniform(-.05,.05))*min(1.25,max(.75,i)); g=min(g,lin(-7)/max(1e-4,float(np.abs(s).max()))); p=(x*2-1)*.8; a=(p+1)*np.pi/4; k=int(t*SR); e=min(N,k+n); L[k0][k:e]+=s[:e-k]*g*np.array([np.cos(a),np.sin(a)],np.float32)*1.2; act[k0].append(t+min(.35,n/SR)); played+=1
    if k0=='LEAD' and not second:   # 低頻的重量：正弦 70→38 Hz，0.45 秒；保持乾聲
        m=int(.45*SR); tt=np.arange(m)/SR; f=38+32*np.exp(-tt/.08); sub=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tt/.16)*np.minimum(1,tt/.004)*lin(SUB); e=min(N,k+m); L['LEAD'][k:e]+=sub[:e-k,None]
for k,(_,_,hp) in TIER.items():
    if hp: L[k]=sosfilt(butter(2,hp,'hp',fs=SR,output='sos'),L[k],axis=0).astype(np.float32)
duck=np.zeros(N); 
last=-9
for t,_ in sorted(d['ults']):   # 大招落地：其他聲音 10 毫秒內退 7 dB，停 0.25 秒，0.7 秒回來
    if t-last<GAP: continue
    last=t; k=int(t*SR); m=int(1.6*SR); tt=np.arange(m)/SR; c=np.where(tt<.25,DUCK*np.minimum(1,tt/.01),DUCK*np.exp(-(tt-.25)/.3)); e=min(N,k+m); duck[k:e]=np.minimum(duck[k:e],c[:e-k])
g=10**(duck/20)[:,None]; rest=(L['HEAVY']+L['MID']+L['LIGHT'])*g; ult=L['LEAD']
rng=np.random.default_rng(7); m=int(1.1*SR); tt=np.arange(m)/SR; ir=(rng.standard_normal((m,2))*np.exp(-tt/.22)[:,None]); ir=sosfilt(butter(2,[180,3200],'bp',fs=SR,output='sos'),ir,axis=0); ir/=np.sqrt((ir**2).sum(0)); send=sosfilt(butter(2,200,'hp',fs=SR,output='sos'),ult*.2+L['HEAVY']*g*.18+L['MID']*g*.12,axis=0); wet=np.stack([fftconvolve(send[:,c],ir[:,c])[:N] for c in (0,1)],1)
mix=ult+rest+wet; look=int(.003*SR); pk=np.abs(mix).max(1); th=lin(-1.5); need=np.minimum(1,th/np.maximum(pk,1e-9)); from scipy.ndimage import minimum_filter1d,uniform_filter1d; lim=uniform_filter1d(minimum_filter1d(need,2*look+1),2*look+1); mix*=lim[:,None]
print(name,'播出',played,f'每秒 {played/ev[-1][0]:.1f}','峰值',f'{db(np.abs(mix).max()):.1f}','整體',f'{db(rms(mix)):.1f}','限幅最多壓',f'{db(lim.min()):.1f} dB'); w=int(.05*SR); env=np.array([rms(mix[k:k+w]) for k in range(0,N-w,w)]); tt=np.arange(len(env))*.05; a=env[(tt>3)&(tt<ev[-1][0])]; print('起伏',f'{db(np.percentile(a,95))-db(np.percentile(a,10)):.1f} dB')
M=[]; [M.append(t) for t,_ in sorted(d['ults']) if not M or t-M[-1]>=GAP]; ov=[db(rms(ult[int(t*SR):int((t+.3)*SR)]))-db(rms(rest[int(t*SR):int((t+.3)*SR)])) for t in M]; print(f'主要大招 {len(M)}/{len(d["ults"])}：落地 0.3 秒內，比同時的其他聲音大',f'{np.median(ov):.1f} dB（中位）；比別人小聲的有',f'{100*np.mean(np.array(ov)<0):.0f}%')
F=np.abs(np.fft.rfft(mix.mean(1)))**2; f=np.fft.rfftfreq(N,1/SR); tot=F[(f>20)&(f<16000)].sum(); print('能量分布',{b:f'{100*F[(f>=lo)&(f<hi)].sum()/tot:.0f}%' for b,lo,hi in (('20-60',20,60),('60-250',60,250),('250-1k',250,1000),('1k-4k',1000,4000),('4k-16k',4000,16000))})
subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-',out],input=np.clip(mix,-1,1).astype(np.float32).tobytes())
subprocess.run(['ffmpeg','-y','-v','error','-ss','6','-t','12','-i',out,'-lavfi','showspectrumpic=s=1300x420:mode=combined:scale=log:fscale=log:legend=0:color=magma:drange=70',out.replace('.wav','.png')])
