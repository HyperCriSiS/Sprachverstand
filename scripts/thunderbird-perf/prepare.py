"""Create an instrumented test copy; never change the distributable build."""
import argparse,json,shutil
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument('--source',default='dist/thunderbird')
parser.add_argument('--output',default='artifacts/thunderbird-perf-run')
parser.add_argument('--paragraphs',type=int,default=100)
parser.add_argument('--format',choices=['html','plain'],default='html')
parser.add_argument('--compose',action='store_true',help='Also open a reply and check that the opened draft is corrected.')
parser.add_argument('--unique',action='store_true',help='Prefix each paragraph with a distinct number.')
parser.add_argument('--marked-every',type=int,default=1,help='Only every Nth paragraph contains gender markers; the others are ordinary prose.')
args=parser.parse_args()
root=Path.cwd()
output=(root/args.output).resolve()
if not output.is_relative_to(root/'artifacts') or not 1<=args.paragraphs<=500 or not 1<=args.marked_every<=args.paragraphs:
    raise SystemExit('Use an artifacts/ output directory, 1–500 paragraphs and 1 ≤ --marked-every ≤ paragraphs.')
output.mkdir(parents=True,exist_ok=True)
shutil.copytree(root/args.source,output/'extension',dirs_exist_ok=True)
scripts=Path(__file__).parent
for name in ['probe.py','instrument.js']:
    shutil.copyfile(scripts/name,output/name)
manifest=output/'extension/manifest.json'
data=json.loads(manifest.read_text(encoding='utf-8'))
data['host_permissions']=['http://127.0.0.1:8765/*']
if args.compose:
    # The optional permission cannot be granted without a user gesture.
    data['optional_permissions']=[p for p in data.get('optional_permissions',[]) if p!='compose']
    data['permissions']=[*data['permissions'],'compose','accountsRead']
(output/'compose').unlink(missing_ok=True)
if args.compose:(output/'compose').touch()
manifest.write_text(json.dumps(data),encoding='utf-8')
content=output/'extension/content.js'
content.write_text((scripts/'instrument.js').read_text(encoding='utf-8')+content.read_text(encoding='utf-8'),encoding='utf-8')
background=output/'extension/background.js'
background.write_text(background.read_text(encoding='utf-8')+'''
browser.runtime.onMessage.addListener(m=>{
 if(m?.type==='sv-qa-report')return fetch('http://127.0.0.1:8765/report',{
   method:'POST',body:JSON.stringify(m)
 }).then(()=>undefined);
});
'''+('''
browser.storage.local.set({'thunderbird.correct-replies-on-open':true});
let svComposeStarted=false;
browser.runtime.onMessage.addListener((m,sender)=>{
 if(m?.type!=='sv-qa-report'||svComposeStarted)return;
 svComposeStarted=true;
 (async()=>{
  const report=value=>fetch('http://127.0.0.1:8765/compose',{method:'POST',body:JSON.stringify(value)});
  let step='query';
  try{
   // Thunderbird refuses a reply to a message opened from a file.
   const shown=await browser.messages.query({subject:'Performance fixture'});
   step='reply to '+JSON.stringify(shown);
   const tab=await browser.compose.beginReply((shown.messages||shown)[0].id);
   step='compose details';
   let details;
   for(let attempt=0;attempt<100;attempt++){
    details=await browser.compose.getComposeDetails(tab.id);
    if(!(details.body||'').includes('Nutzer:innen')&&(details.body||'').includes('Die Nutzer und Mitarbeiter lesen.'))break;
    await new Promise(resolve=>setTimeout(resolve,100));
   }
   await report({type:details.type,isPlainText:details.isPlainText,body:details.body});
  }catch(error){await report({error:step+': '+String(error)});}
 })();
});
''' if args.compose else ''),encoding='utf-8')
prose='Wir haben die Unterlagen für das Projekt am Montag besprochen und schicken die Zusammenfassung morgen.'
paragraphs=[(f'{index+1}. ' if args.unique else '')+('Die Nutzer:innen und Mitarbeiter*innen lesen.' if index%args.marked_every==0 else prose) for index in range(args.paragraphs)]
body='<html><body>'+''.join('<p>'+text+'</p>' for text in paragraphs)+'</body></html>' if args.format=='html' else '\n\n'.join(paragraphs)
(output/'test.eml').write_text('From: max@example.com\nTo: max@example.com\nSubject: Performance fixture\nDate: Mon, 02 Nov 2026 10:00:00 +0000\nMessage-ID: <max@example.com>\nMIME-Version: 1.0\nContent-Type: text/'+args.format+'; charset=UTF-8\n\n'+body,encoding='utf-8')
print('Diagnostic copy prepared:',output)
