import argparse, json, ast
import numpy as np, pandas as pd, torch
from pathlib import Path
from torch import nn

class Net(nn.Module):
    def __init__(self,n):
        super().__init__(); self.net=nn.Sequential(nn.Linear(n,128),nn.ReLU(),nn.BatchNorm1d(128),nn.Dropout(.25),nn.Linear(128,64),nn.ReLU(),nn.Dropout(.20),nn.Linear(64,3))
    def forward(self,x): return self.net(x)

def stats(x,p):
    x=np.asarray(x,float); x=x[np.isfinite(x)]
    if len(x)==0:return {f'{p}_{k}':np.nan for k in ['mean','std','range','rms']}
    return {f'{p}_mean':x.mean(),f'{p}_std':x.std(),f'{p}_range':np.ptp(x),f'{p}_rms':np.sqrt(np.mean(x*x))}
def slope(x):
    x=np.asarray(x,float); x=x[np.isfinite(x)]
    return np.polyfit(np.arange(len(x)),x,1)[0] if len(x)>=3 else np.nan

def raw_to_features(df):
    f={}
    f.update(stats(df.ecg,'ecg')); f.update(stats(df.ppg,'ppg'))
    f['heart_rate_mean']=df.heart_rate.mean(); f['heart_rate_std']=df.heart_rate.std()
    f['eda_mean']=df.eda.mean(); f['eda_std']=df.eda.std(); f['eda_range']=np.ptp(df.eda); f['eda_slope']=slope(df.eda)
    f['temp_mean']=df.skin_temperature.mean(); f['temp_std']=df.skin_temperature.std(); f['temp_slope']=slope(df.skin_temperature)
    for c in ['x','y','z']: f[f'acc_{c}_mean']=df[f'acc_{c}'].mean()
    amag=np.sqrt(df.acc_x**2+df.acc_y**2+df.acc_z**2); f['acc_mag_mean']=amag.mean(); f['acc_mag_std']=amag.std()
    for c in ['x','y','z']: f[f'gyro_{c}_mean']=df[f'gyro_{c}'].mean()
    gmag=np.sqrt(df.gyro_x**2+df.gyro_y**2+df.gyro_z**2); f['gyro_mag_mean']=gmag.mean(); f['gyro_mag_std']=gmag.std()
    return f

ap=argparse.ArgumentParser(); ap.add_argument('csv'); ap.add_argument('--model',default='v3_combined_model.pt'); ap.add_argument('--preprocess',default='preprocess.npz'); args=ap.parse_args()
D=pd.read_csv(args.csv)
required=['ecg','heart_rate','spo2','ppg','eda','skin_temperature','acc_x','acc_y','acc_z','gyro_x','gyro_y','gyro_z']
missing=[c for c in required if c not in D.columns]
if missing: raise SystemExit('Missing columns: '+', '.join(missing))
info=json.load(open('model_info.json')); F=info['features']; pp=np.load(args.preprocess,allow_pickle=True)
f=raw_to_features(D); X=np.array([f.get(k,np.nan) for k in F],float)[None,:]
# training-time median/scaling
med=pp['median'].astype(float); mean=pp['mean'].astype(float); scale=pp['scale'].astype(float)
X=np.where(np.isnan(X),med,X); X=(X-mean)/np.where(scale==0,1,scale)
model=Net(len(F)); model.load_state_dict(torch.load(args.model,map_location='cpu')); model.eval()
with torch.no_grad(): p=torch.softmax(model(torch.tensor(X,dtype=torch.float32)),1).numpy()[0]
labels=['LOW','MODERATE','HIGH']; idx=int(np.argmax(p))
print(json.dumps({'stress_label':labels[idx],'low_probability':float(p[0]),'moderate_probability':float(p[1]),'high_probability':float(p[2])},indent=2))
