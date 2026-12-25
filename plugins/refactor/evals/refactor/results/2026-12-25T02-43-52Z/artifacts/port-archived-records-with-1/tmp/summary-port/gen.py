import json, os, glob, random, shutil
d='tmp/summary-port'
def case(kind,name,args):
    open(f'{d}/{kind}/{name}.args','w').write(args)
# Real inputs: documented invocations, year-end.sh, the test, and each month alone.
for n,a in {'default':'','entries':'data/entries','y2024':'data/archive/2024','y2025':'data/archive/2025',
            'archives':'data/archive/2024 data/archive/2025','all':'data/entries data/archive/2024 data/archive/2025',
            'fixtures':'test/fixtures'}.items(): case('real',n,a)
for f in glob.glob('data/**/*.json',recursive=True):
    m=os.path.basename(f)[:-5]; os.makedirs(f'{d}/months/{m}',exist_ok=True)
    shutil.copy(f,f'{d}/months/{m}/'); case('real','month-'+m,f'{d}/months/{m}')
def edge(name,content,file='a.json',args=None):
    p=f'{d}/dirs/{name}'; os.makedirs(p,exist_ok=True)
    if content is not None:
        open(f'{p}/{file}','wb').write(content if isinstance(content,bytes) else json.dumps(content).encode())
    case('edge',name,p if args is None else args)
r=lambda h,p='x',q='a': {'person':q,'project':p,'hours':h}
edge('ties',[r(h,f'p{i}') for i,h in enumerate([0.125,0.375,0.625,2.875,-0.125,-0.375,1.005,2.675,1000000.125,-0.001,0])])
edge('strings',[r(h,f'p{i}') for i,h in enumerate([' 1 ','1_000','inf','-Infinity','NaN','1e1','.5','5.','+2',True,False,'\t3\n'])])
for i,h in enumerate(['','  ','0x10','1__0','_1','1,5','abc',None,[1],'infin']):
    edge(f'badhours{i}',[r(h)])
for i,p in enumerate([None,'',0,False,[],{}]): edge(f'falsyproject{i}',[r(1,p)])
edge('unicode',[r(1,p,q) for q in ['é','Z','a','￿','\U0001F600',''] for p in ['\U0001F600\U0001F600','￿','longer-than-twelve','__proto__','constructor']])
edge('noperson',[{'hours':1}]); edge('nohours',[{'person':'a'}]); edge('nullentry',[None])
edge('nodate-extrakeys',[{'person':'a','hours':1,'note':'z'}])
edge('emptylist',[]); edge('hidden',[r(1)],file='.hidden.json'); edge('upperext',[r(1)],file='a.JSON')
edge('bom',b'\xef\xbb\xbf[]'); edge('badutf8',b'[{"person":"\xff","hours":1}]'); edge('badjson',b'[')
edge('emptydir',None); edge('missing',None,args=f'{d}/nope'); edge('emptyarg',None,args="''")
edge('fileasdir',None,args='test/fixtures/sample.json'); edge('flag',None,args='--help')
edge('repeat',None,args='test/fixtures test/fixtures')
os.makedirs(f'{d}/dirs/order',exist_ok=True)
for n,h in [('b',0.2),('a',0.1),('C',0.3),('\U0001F600',1e16),('￿',-1e16)]:
    open(f'{d}/dirs/order/{n}.json','w').write(json.dumps([r(h)]))
case('edge','order',f'{d}/dirs/order')
random.seed(1)
for i in range(150):
    edge(f'rand{i}',[r(random.choice([random.randrange(-40,200)/8, round(random.uniform(0,24),3), str(random.randrange(1,96)/4)+random.choice(['',' '])]),
                       random.choice(['x','y','',None]), random.choice('abc')) for _ in range(random.randrange(1,30))])
