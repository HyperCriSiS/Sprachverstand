import json,time,subprocess,os,socket,threading,sys
from http.server import HTTPServer,BaseHTTPRequestHandler
reports=[];compose=[]
class Handler(BaseHTTPRequestHandler):
 def do_POST(self):
  (compose if self.path=='/compose' else reports).append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
  Path('/qa/results-'+os.environ.get('VARIANT','baseline')+'.json').write_text(json.dumps(reports,indent=2))
  self.send_response(200);self.end_headers()
 def log_message(self,*args):pass
server=HTTPServer(("127.0.0.1",8765),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
from pathlib import Path
from marionette_driver.marionette import Marionette
p=Path('/tmp/tb-profile');p.mkdir(exist_ok=True)
prefs={'marionette.port':2828,'mail.provider.enabled':False,'mail.shell.checkDefaultClient':False,'mail.startup.enabledMailCheckOnce':False,'mailnews.start_page.enabled':False,'app.update.enabled':False,'datareporting.policy.dataSubmissionEnabled':False,'toolkit.telemetry.enabled':False,'browser.tabs.remote.autostart':False,'devtools.console.stdout.chrome':True}
(p/'user.js').write_text('\n'.join('user_pref('+json.dumps(k)+','+json.dumps(v)+');' for k,v in prefs.items()))
log=open('/qa/tb.log','w')
process=subprocess.Popen(['thunderbird','--no-remote','--profile',str(p),'--marionette','--remote-allow-system-access'],stdout=log,stderr=log,env={**os.environ,'MOZ_DISABLE_CONTENT_SANDBOX':'1'})
try:
 for _ in range(120):
  try:
   socket.create_connection(('localhost',2828),1).close();break
  except OSError:time.sleep(.5)
 m=Marionette('localhost',port=2828);m.start_session();m.set_context('chrome')
 print('VERSION',m.execute_script('return Services.appinfo.version'),flush=True)
 print('WINDOWS',m.execute_script('return Array.from(Services.wm.getEnumerator(null)).map(w=>({url:w.location.href,type:w.document.documentElement.getAttribute("windowtype")}))'),flush=True)
 print('INSTALL',m.execute_async_script('''const done=arguments[arguments.length-1];const {AddonManager}=ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs");const f=Components.classes["@mozilla.org/file/local;1"].createInstance(Components.interfaces.nsIFile);f.initWithPath("/qa/extension");AddonManager.installTemporaryAddon(f).then(a=>done(a.id),e=>done(String(e)));'''),flush=True)
 time.sleep(2)
 if Path('/qa/compose').exists():
  # A reply needs an account with an identity.
  m.execute_script('''const {MailServices}=ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");MailServices.accounts.createLocalMailAccount();const server=MailServices.accounts.createIncomingServer("qa","example.com","pop3");server.loginAtStartUp=false;server.doBiff=false;const account=MailServices.accounts.createAccount();account.incomingServer=server;const identity=MailServices.accounts.createIdentity();identity.email="max@example.com";identity.fullName="QA";identity.composeHtml=true;account.addIdentity(identity);MailServices.accounts.defaultAccount=account;const folder=MailServices.accounts.localFoldersServer.rootFolder.QueryInterface(Components.interfaces.nsIMsgLocalMailFolder).createLocalSubfolder("QA");folder.QueryInterface(Components.interfaces.nsIMsgLocalMailFolder).addMessage("From - Mon Nov  2 10:00:00 2026\\n"+arguments[0]+"\\n");''',script_args=[Path('/qa/test.eml').read_text(encoding='utf-8')])
 for index in range(6):
  fixture=Path('/qa/test.eml').read_bytes()
  Path(f'/qa/mail{index}.eml').write_bytes(fixture)
  m.execute_script('''const {MailUtils}=ChromeUtils.importESModule("resource:///modules/MailUtils.sys.mjs");const f=Components.classes["@mozilla.org/file/local;1"].createInstance(Components.interfaces.nsIFile);f.initWithPath(arguments[0]);MailUtils.openEMLFile(Services.wm.getMostRecentWindow("mail:3pane"),f,Services.io.newFileURI(f));''',script_args=[f'/qa/mail{index}.eml'])
  deadline=time.monotonic()+10
  while len(reports)<=index and time.monotonic()<deadline:time.sleep(.05)
  if len(reports)<=index:raise RuntimeError('No diagnostic report: '+Path('/qa/tb.log').read_text()[-1500:])
  expected=fixture.count(b'Die Nutzer:innen und Mitarbeiter*innen lesen.')
  assert expected>0 and reports[index]['done'] is not None and reports[index]['corrected']==reports[index]['paragraphs']==expected, reports[index]
  print('REPORT',json.dumps(reports[index]),flush=True)
 Path('/qa/results-'+os.environ.get('VARIANT','baseline')+'.json').write_text(json.dumps(reports,indent=2))
 if Path('/qa/compose').exists():
  deadline=time.monotonic()+30
  while not compose and time.monotonic()<deadline:time.sleep(.1)
  assert compose and compose[0].get('type')=='reply' and 'Nutzer:innen' not in compose[0].get('body','x Nutzer:innen') and 'Die Nutzer und Mitarbeiter lesen.' in compose[0]['body'], compose
  print('COMPOSE',json.dumps({**compose[0],'body':compose[0]['body'][:300]}),flush=True)
 # Thunderbird logs an error when a queried script id is not registered.
 assert 'does not exist' not in Path('/qa/tb.log').read_text(errors='replace'), 'Console error in tb.log'
finally:
 process.terminate()
 server.shutdown()
