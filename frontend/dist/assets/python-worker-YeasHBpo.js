(function(){"use strict";const _=`
import sys
import traceback

def _city_of_code_run(source):
    try:
        try:
            code = compile(source, "<code>", "exec")
        except SyntaxError as error:
            return {"ok": False, "errorType": type(error).__name__,
                    "message": error.msg, "line": error.lineno}

        try:
            exec(code, {"__name__": "__main__"})
        except SystemExit:
            pass
        except BaseException as error:
            line = None
            for frame in traceback.extract_tb(error.__traceback__):
                if frame.filename == "<code>":
                    line = frame.lineno
            return {"ok": False, "errorType": type(error).__name__,
                    "message": str(error), "line": line}

        return {"ok": True}
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
`;let o=null,i=null,s=null;function a(e){const t=new TextDecoder;let r="";return{write(n){r+=t.decode(n,{stream:!0});const y=r.split(`
`);return r=y.pop(),y.forEach(m=>d(e,m)),n.length},flush(){r+=t.decode(),r&&d(e,r),r=""}}}const u=a("stdout"),l=a("stderr");function c(e){self.postMessage(e)}function d(e,t){if(!(!s||s.truncated)){if(s.chars+=t.length+1,s.chars>2e4){s.truncated=!0,c({type:"truncated",id:s.id});return}c({type:"output",id:s.id,stream:e,text:t})}}async function f(e){try{const{loadPyodide:t}=await import(`${e}pyodide.mjs`);o=await t({indexURL:e}),o.setStdout({write:r=>u.write(r),isatty:!0}),o.setStderr({write:r=>l.write(r),isatty:!0}),o.setStdin({error:!0}),o.runPython(_),i=o.globals.get("_city_of_code_run"),c({type:"ready"})}catch(t){c({type:"load-error",message:String((t==null?void 0:t.message)??t)})}}function p({id:e,code:t}){s={id:e,chars:0,truncated:!1};let r;try{const n=i(t);r=n.toJs({dict_converter:Object.fromEntries}),n.destroy()}catch(n){r={ok:!1,errorType:"InternalError",message:String((n==null?void 0:n.message)??n),line:null}}u.flush(),l.flush(),c({type:"done",id:e,result:r}),s=null}self.onmessage=({data:e})=>{e.type==="init"?f(e.indexURL):e.type==="run"&&p(e)}})();
