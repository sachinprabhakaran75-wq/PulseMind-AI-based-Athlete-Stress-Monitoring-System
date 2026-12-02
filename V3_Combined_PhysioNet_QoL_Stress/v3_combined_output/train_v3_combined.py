import os, re, ast, json, warnings
import numpy as np, pandas as pd
from pathlib import Path
from sklearn.model_selection import GroupShuffleSplit
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import accuracy_score, f1_score, classification_report, confusion_matrix
from sklearn.utils.class_weight import compute_class_weight
import torch
from torch import nn

warnings.filterwarnings('ignore')
SEED=42
np.random.seed(SEED); torch.manual_seed(SEED)
BASE=Path('/mnt/data')
QOL=BASE/'qol/data'
PHY=BASE/'wearable_ds/wearable-device-dataset-from-induced-stress-and-structured-exercise-sessions-1.0.0'
OUT=BASE/'v3_combined_output'; OUT.mkdir(exist_ok=True)

FEATURES=[
 'ecg_mean','ecg_std','ecg_range','ecg_rms',
 'ppg_mean','ppg_std','ppg_range','ppg_rms',
 'heart_rate_mean','heart_rate_std',
 'eda_mean','eda_std','eda_range','eda_slope',
 'temp_mean','temp_std','temp_slope',
 'acc_x_mean','acc_y_mean','acc_z_mean','acc_mag_mean','acc_mag_std',
 'gyro_x_mean','gyro_y_mean','gyro_z_mean','gyro_mag_mean','gyro_mag_std'
]

def stats(x, prefix):
    x=np.asarray(x,dtype=float); x=x[np.isfinite(x)]
    if x.size==0: return {f'{prefix}_{k}':np.nan for k in ['mean','std','range','rms']}
    return {f'{prefix}_mean':float(np.mean(x)), f'{prefix}_std':float(np.std(x)), f'{prefix}_range':float(np.ptp(x)), f'{prefix}_rms':float(np.sqrt(np.mean(x*x)))}

def slope(x):
    x=np.asarray(x,dtype=float); x=x[np.isfinite(x)]
    if len(x)<3:return np.nan
    return float(np.polyfit(np.arange(len(x)),x,1)[0])

def read_empatica(p):
    d=pd.read_csv(p,header=None)
    start=pd.to_datetime(d.iloc[0,0],utc=True); fs=float(d.iloc[1,0]); vals=d.iloc[2:].astype(float).to_numpy()
    return start,fs,vals

def interval_features(folder, a, b):
    out={}
    # EDA TEMP ACC BVP HR
    for name in ['EDA','TEMP','BVP','HR']:
        p=folder/f'{name}.csv'
        if not p.exists(): continue
        start,fs,v=read_empatica(p)
        i0=max(0,int(np.floor(a*fs))); i1=min(len(v),int(np.ceil(b*fs)))
        z=v[i0:i1]
        if name=='EDA':
            s=stats(z[:,0] if z.ndim>1 else z,'eda'); out.update(s); out['eda_slope']=slope(z[:,0] if z.ndim>1 else z)
        elif name=='TEMP':
            s=stats(z[:,0] if z.ndim>1 else z,'temp'); out.update({'temp_mean':s['temp_mean'],'temp_std':s['temp_std']}); out['temp_slope']=slope(z[:,0] if z.ndim>1 else z)
        elif name=='BVP': out.update(stats(z[:,0] if z.ndim>1 else z,'ppg'))
        elif name=='HR':
            s=stats(z[:,0] if z.ndim>1 else z,'heart_rate'); out.update({'heart_rate_mean':s['heart_rate_mean'],'heart_rate_std':s['heart_rate_std']})
    p=folder/'ACC.csv'
    if p.exists():
        start,fs,v=read_empatica(p); i0=max(0,int(a*fs)); i1=min(len(v),int(b*fs)); z=v[i0:i1]
        if len(z):
            out.update({f'acc_{c}_mean':float(np.mean(z[:,j])) for j,c in enumerate('xyz')})
            mag=np.linalg.norm(z,axis=1); out['acc_mag_mean']=float(np.mean(mag)); out['acc_mag_std']=float(np.std(mag))
    # no gyro in PhysioNet
    for k in ['gyro_x_mean','gyro_y_mean','gyro_z_mean','gyro_mag_mean','gyro_mag_std','ecg_mean','ecg_std','ecg_range','ecg_rms']:
        out.setdefault(k,np.nan)
    return out

def physionet_rows():
    rows=[]
    lv1=pd.read_csv(PHY/'Stress_Level_v1.csv',index_col=0)
    lv2=pd.read_csv(PHY/'Stress_Level_v2.csv',index_col=0)
    base=PHY/'Wearable_Dataset/STRESS'
    for subjdir in sorted(base.iterdir()):
        if not subjdir.is_dir(): continue
        sid=subjdir.name
        if sid.startswith('S') and sid in lv1.index:
            scores=lv1.loc[sid].to_dict(); intervals=[('Stroop',3,4),('TMCT',5,6),('Real Opinion',7,8),('Opposite Opinion',9,10),('Subtract',11,12)]
            version='v1'
        elif sid.startswith('f') and sid in lv2.index:
            scores=lv2.loc[sid].to_dict(); intervals=[('TMCT',2,3),('Real Opinion',4,5),('Opposite Opinion',6,7),('Subtract',8,9)]
            version='v2'
        else: continue
        tags=pd.read_csv(subjdir/'tags.csv',header=None).iloc[:,0].dropna().tolist()
        # tags are absolute UTC strings; convert to seconds from EDA start
        start,_,_=read_empatica(subjdir/'EDA.csv')
        tagsecs=[]
        for t in tags:
            try: tagsecs.append((pd.to_datetime(t,utc=True)-start).total_seconds())
            except: pass
        for stage,i,j in intervals:
            if i>=len(tagsecs) or j>=len(tagsecs): continue
            a,b=tagsecs[i],tagsecs[j]
            if b<=a: continue
            score=float(scores.get(stage,np.nan))
            if not np.isfinite(score): continue
            label=0 if score<=3 else (1 if score<=6 else 2)
            f=interval_features(subjdir,a,b)
            f.update({'dataset':'PhysioNet','participant_id':sid,'label':label,'raw_score':score,'stage':stage,'window_start':a,'window_end':b})
            rows.append(f)
    return pd.DataFrame(rows)

def parse_wave(s):
    try:
        return np.asarray(ast.literal_eval(s.replace('\n',' ')),dtype=float)
    except:
        nums=re.findall(r'-?\d+(?:\.\d+)?',str(s)); return np.array([float(x) for x in nums])

def qol_rows():
    ecg=pd.read_csv(QOL/'ecg.csv'); eda=pd.read_csv(QOL/'eda.csv'); hr=pd.read_csv(QOL/'fitbit_heart_rate_per_second.csv')
    rows=[]
    # one labelled phase per ECG recording; aggregate EDA for same user+phase, HR around ECG timestamp +- 10 min
    for _,r in ecg.iterrows():
        uid=r.username; phase=r.phase; label=0 if phase=='relax' else 2
        w=parse_wave(r.waveform_samples); f={}
        f.update(stats(w,'ecg'))
        f['heart_rate_mean']=float(r.heart_rate) if pd.notna(r.heart_rate) else np.nan; f['heart_rate_std']=0.0
        de=eda[(eda.username==uid)&(eda.phase==phase)&(eda.valid_data==True)]
        if len(de):
            z=de.scl_avg.to_numpy(float); f.update({'eda_mean':float(np.mean(z)),'eda_std':float(np.std(z)),'eda_range':float(np.ptp(z)),'eda_slope':slope(z)})
        else:
            for k in ['eda_mean','eda_std','eda_range','eda_slope']: f[k]=np.nan
        # no PPG/TEMP/ACC/GYRO in QoL files
        for k in FEATURES:
            f.setdefault(k,np.nan)
        f.update({'dataset':'QoL_Stress','participant_id':uid,'label':label,'raw_score':np.nan,'stage':phase,'window_start':np.nan,'window_end':np.nan})
        rows.append(f)
    return pd.DataFrame(rows)

print('Building PhysioNet features...')
phy=physionet_rows(); print('PhysioNet rows',len(phy))
print('Building QoL_Stress features...')
qol=qol_rows(); print('QoL rows',len(qol))
all_df=pd.concat([phy,qol],ignore_index=True)
all_df=all_df[['dataset','participant_id','label','raw_score','stage','window_start','window_end']+FEATURES]
all_df.to_csv(OUT/'combined_v3_features.csv',index=False)
print('class counts',all_df.label.value_counts().sort_index().to_dict())

X=all_df[FEATURES].replace([np.inf,-np.inf],np.nan).to_numpy(float); y=all_df.label.to_numpy(int); groups=all_df.participant_id.to_numpy(str)
# group split 70/15/15
G=GroupShuffleSplit(n_splits=1,test_size=0.30,random_state=SEED); tr,te=next(G.split(X,y,groups))
G2=GroupShuffleSplit(n_splits=1,test_size=0.50,random_state=SEED); tr2,va=next(G2.split(X[tr],y[tr],groups[tr])); va=tr[va]; tr=tr[tr2]
imp=SimpleImputer(strategy='median', keep_empty_features=True); scaler=StandardScaler()
Xtr=imp.fit_transform(X[tr]); Xva=imp.transform(X[va]); Xte=imp.transform(X[te])
Xtr=scaler.fit_transform(Xtr); Xva=scaler.transform(Xva); Xte=scaler.transform(Xte)
np.savez(OUT/'preprocess.npz',median=imp.statistics_,mean=scaler.mean_,scale=scaler.scale_,features=np.array(FEATURES))

class Net(nn.Module):
    def __init__(self,n):
        super().__init__(); self.net=nn.Sequential(nn.Linear(n,128),nn.ReLU(),nn.BatchNorm1d(128),nn.Dropout(.25),nn.Linear(128,64),nn.ReLU(),nn.Dropout(.20),nn.Linear(64,3))
    def forward(self,x): return self.net(x)

Xt=torch.tensor(Xtr,dtype=torch.float32); Yt=torch.tensor(y[tr],dtype=torch.long); Xv=torch.tensor(Xva,dtype=torch.float32); Yv=torch.tensor(y[va],dtype=torch.long)
classes=np.array([0,1,2]); cw=compute_class_weight('balanced',classes=classes,y=y[tr]); weights=torch.tensor(cw,dtype=torch.float32)
model=Net(len(FEATURES)); opt=torch.optim.AdamW(model.parameters(),lr=1e-3,weight_decay=1e-4); lossfn=nn.CrossEntropyLoss(weight=weights)
best=None; bestval=-1; patience=20; bad=0
for epoch in range(1,151):
    model.train(); opt.zero_grad(); loss=lossfn(model(Xt),Yt); loss.backward(); opt.step()
    model.eval();
    with torch.no_grad(): pv=model(Xv).argmax(1).numpy()
    f=f1_score(y[va],pv,average='macro')
    if f>bestval:
        bestval=f; best=model.state_dict(); bad=0
    else: bad+=1
    if bad>=patience: break
model.load_state_dict(best)
model.eval()
with torch.no_grad():
    prob=torch.softmax(model(torch.tensor(Xte,dtype=torch.float32)),1).numpy(); pred=prob.argmax(1)
acc=accuracy_score(y[te],pred); mf1=f1_score(y[te],pred,average='macro',zero_division=0)
print('TEST accuracy',acc,'macroF1',mf1)
report=classification_report(y[te],pred,labels=[0,1,2],target_names=['low','moderate','high'],zero_division=0,output_dict=True)
metrics={'test_accuracy':acc,'test_macro_f1':mf1,'classification_report':report,'confusion_matrix':confusion_matrix(y[te],pred,labels=[0,1,2]).tolist(),'train_rows':len(tr),'val_rows':len(va),'test_rows':len(te),'train_participants':len(set(groups[tr])),'val_participants':len(set(groups[va])),'test_participants':len(set(groups[te])),'rows_by_dataset':all_df.dataset.value_counts().to_dict(),'class_counts':all_df.label.value_counts().sort_index().to_dict()}
json.dump(metrics,open(OUT/'metrics.json','w'),indent=2)
torch.save(model.state_dict(),OUT/'v3_combined_model.pt')
with open(OUT/'model_info.json','w') as f: json.dump({'features':FEATURES,'classes':['low','moderate','high']},f,indent=2)
print(json.dumps(metrics,indent=2))
