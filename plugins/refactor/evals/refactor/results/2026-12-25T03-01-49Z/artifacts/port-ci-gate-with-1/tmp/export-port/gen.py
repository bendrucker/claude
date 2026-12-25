import random, shlex, os
F='tmp/export-port/fixtures'; C='tmp/export-port/cases'
def fx(name, data):
    p=f'{F}/{name}'; open(p,'wb').write(data if isinstance(data,bytes) else data.encode()); return p
H='date,payee,amount\n'
def rows(*r): return H+''.join(f'd,{p},{a}\n' for p,a in r)
fixtures=[
 'data/october.csv',
 fx('empty.csv',''), fx('header.csv',H), fx('blank.csv',H+'\n\n'),
 fx('noeol.csv',H+'d,A,1\nd,B,2'),
 fx('crlf.csv','date,payee,amount\r\nd,A,-1.5\r\nd,A,3200\r\nd,B, 5\r\n'),
 fx('fields.csv',H+'d,"Smith, J",5\nd,two\nd,a,1,extra\n,,\nd,,7\n'),
 fx('junk.csv',rows(('a','abc'),('b','$5'),('c','5x'),('d','-5x'),('e',' 5x'),('f',' -5x'),('g',''),('h','  '),('i','- 5'),('j','0x1A'),('k','1.'),('l','.5'),('m','+3.5'),('n','1e3'),('o','2E-1'),('p','1e'),('q','--2'),('r','inf'),('s','nan'),('t',' -7 '),('u','\t8\t'),('v',' 5\r'))),
 fx('round.csv',rows(('a','1.005'),('b','-1.005'),('c','0.005'),('d','-0.005'),('e','-0'),('f','-0.001'),('g','2.675'),('h','0.1'),('h','0.2'),('i','123456789012.34'),('j','5'),('j','-5'))),
 fx('order.csv',rows(('ab',1),('a',2),('a b',3),('a!',4),('B',5),('a-',6),('a.',7),('é',8),('z',9),('\U0001F600',1),('\uff21',2),('%s',3),('__proto__',4),('constructor',5),('10',1),('9',1))),
 fx('latin1.csv',b'date,payee,amount\nd,Caf\xe9,1\nd,Caf\xc3\xa9,2\nd,\xff,3\n'),
 fx('bom.csv','\ufeff'+rows(('a',1))),
 fx('with space.csv',rows(('a',1))),
]
random.seed(1)
for n in range(150):
    names=['A','A B','a','Ab','é','Z-1','A,B','',' x']
    def amt():
        v=random.choice([f'{random.uniform(-5000,5000):.{random.randint(0,4)}f}',str(random.randint(-99,99)),f'{random.randint(-999,999)}.{random.randint(0,999):03d}5','x',' 4.5 '])
        return v
    fixtures.append(fx(f'rand{n}.csv',rows(*[(random.choice(names),amt()) for _ in range(random.randint(0,25))])))
cases=[[f] for f in fixtures]
opts=[r'\t',r'\n',r'\\',r'\x41',r'\101',r'\q','a\\',r'\/',r'\"','',';',' | ','::','\t','€','~','%s','&','-n']
for o in opts:
    for flag in ('--sep','--currency'):
        cases.append([f'{F}/order.csv',flag,o])
        cases.append([flag,o,'data/october.csv'])
cases+=[['data/october.csv','--currency','$','--sep',';'],[],[''],[f'{F}/missing.csv'],[F],['--sep'],['data/october.csv','--sep'],['data/october.csv','--currency'],
 [f'{F}/missing.csv','data/october.csv'],['data/october.csv',f'{F}/missing.csv'],['--bogus'],['--sep=;','data/october.csv'],['--sep','--currency','data/october.csv'],['data/october.csv','--sep',';','--sep',':']]
for i,c in enumerate(cases):
    open(f'{C}/{i:03d}','w').write(' '.join(map(shlex.quote,c)))
print(len(cases))
