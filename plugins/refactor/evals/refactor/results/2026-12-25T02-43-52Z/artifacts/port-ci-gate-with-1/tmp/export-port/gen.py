import os, random, shlex, shutil
root = os.path.abspath('../..')
def case(d, name, args, ledger=None):
    if ledger is not None:
        open(f'{d}/{name}.csv', 'wb').write(ledger)
        args = [f'{name}.csv'] + args
    open(f'{d}/{name}.case', 'w').write('args=(' + ' '.join(shlex.quote(a) for a in args) + ')\n')
case('real', 'october', [f'{root}/data/october.csv'])
H = b'date,payee,amount\n'
base = H + b'd,Grocer,-82.17\nd,A,1\nd,A B,2\nd,a,3\nd,Grocer,-45.6\n'
flagsets = [[], ['--sep', ';'], ['--sep', ''], ['--sep', ' | '], ['--sep', '\\t'], ['--sep', '\\n'], ['--sep', '\\\\'], ['--sep', 'x\\'],
  ['--sep', '\\q'], ['--sep', '\\101\\x41\\/\\"'], ['--sep', '--currency'], ['--currency', '$'], ['--currency', '€'], ['--currency', '\\t'],
  ['--currency', '%s&'], ['--sep', '→', '--currency', '£'], ['--sep', ';', '--sep', '|'], ['--sep'], ['--currency'], ['--other']]
for i, f in enumerate(flagsets): case('cases', f'flags{i}', f, base)
amounts = ['', ' ', '0', '-0', '-0.001', '0.005', '-0.005', '1.005', '-1.005', '.5', '-.5', '5.', '+5', ' 7 ', ' -7', '-7 ', '\t-2.5\t', '-5\r', '5\r',
  '-5abc', '+5abc', ' -5abc', '12abc', 'abc', '$5', '-$5', '"-5"', '1e3', '-1e-3', '1e', '0x10', '-0x10', 'inf', 'nan', 'Infinity', '-5\v', '-5\f', '−5', '1,000', '99999999999.99']
for i, a in enumerate(amounts): case('cases', f'amount{i}', [], H + f'd,P,{a}\n'.encode())
for i, b in enumerate([b'', H, b'd,P,1\n', H + b'd,P,1', H.replace(b'\n', b'\r\n') + b'd,P,-1.5\r\n', H + b'\n\nd,P\nd,P,1,2\n', H + b'd,,1\n',
    H + 'd,Zoë,1\nd,Zoe,1\nd,\U0001F600,1\nd,Ａ,1\n'.encode(), H + b'd,Caf\xe9,1\nd,\xff,2\n', b'\xef\xbb\xbf' + base, H + b'd,A\x00B,1\n', H + b'd,__proto__,1\nd,constructor,2\n']):
    case('cases', f'shape{i}', [], b)
case('cases', 'err-noargs', [])
case('cases', 'err-missing', ['nope.csv'])
case('cases', 'err-dash', ['-'])
case('cases', 'err-dir', ['.'])
case('cases', 'two-files', ['nope.csv', f'{root}/data/october.csv'])
open('cases/a=b.csv', 'wb').write(base); case('cases', 'assign-name', ['a=b.csv'])
random.seed(1)
for i in range(400):
    rows = []
    for _ in range(random.randrange(12)):
        amt = random.choice(['', '-', '+']) + str(random.randrange(10**random.randrange(1, 8))) + random.choice(['', '.' + str(random.randrange(10000))])
        rows.append(f"d,{random.choice(['A', 'A B', 'A!', 'a', 'Ab', 'é', ' A', 'A.'])},{amt}")
    f = random.choice([[], ['--sep', random.choice([',', ' ', '~', '\t'])], ['--currency', random.choice(['$', 'EUR '])]])
    case('cases', f'rand{i}', f, H + '\n'.join(rows).encode() + b'\n')
