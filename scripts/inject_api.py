"""Adds the API layer (prototype/api-layer.js) to the prototype page.

The prototype file stays as it is, so the sample-data demo keeps working. This script produces the version
the app uses. Every edit must match exactly once, so a changed prototype fails loudly instead of silently
losing a hook.

Usage: python3 scripts/inject_api.py prototype/swamisaranam.html out.html
"""
import pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent.parent


def once(s, old, new):
    n = s.count(old)
    if n != 1:
        raise SystemExit(f"inject_api: expected 1 match, found {n} for: {old[:80]!r}")
    return s.replace(old, new)


def inject(html: str) -> str:
    layer = (HERE / "prototype" / "api-layer.js").read_text(encoding="utf-8")
    s = html
    # 1. the layer goes in front of render(), after the screens (V) exist
    s = once(s, "function render(){", "/*API-LAYER-START*/\n" + layer + "\n/*API-LAYER-END*/\nfunction render(){")
    # 2. sign-in gate and nav
    s = once(s, "nav();const v=document.getElementById('view');v.innerHTML=demoBar()+V[S.tab]();save();bind(v);",
             "const gate=API.on&&!API.ready;nav();document.getElementById('nav').style.display=gate?'none':'';"
             "const v=document.getElementById('view');v.innerHTML=demoBar()+(gate?API.gate():V[S.tab]());if(!gate)save();bind(v);")
    # 3. content for today comes from the server
    s = once(s, "const pick=(cat,d)=>{", "const pick=(cat,d)=>{if(API.on)return API.pick(cat,d);")
    # 4. listens, reads and shares are counted on the server
    s = once(s, "const logEv=(k,id)=>{S.ev.push({k,id,d:cdate()})};",
             "const logEv=(k,id)=>{S.ev.push({k,id,d:cdate()});if(API.on&&API.ready)API.engage(k,id)};")
    # 5. no demo scenarios against a real account
    s = once(s, "const demoBar=()=>`", "const demoBar=()=>API.on?'':`")
    # 6. the Guruswami name
    s = once(s, "const gname=()=>S.app&&S.app.status==='APPROVED'?S.app.name:GURU.name;",
             "const gname=()=>API.on&&API.me&&API.me.displayName?API.me.displayName:(S.app&&S.app.status==='APPROVED'?S.app.name:GURU.name);")
    # 7. no sample members, sample Guruswamis or sample checklist when the server is the source
    s = once(s, "if(S.irum===undefined)S.irum={code:SAMPLE_CODE", "if(!API.on){if(S.irum===undefined)S.irum={code:SAMPLE_CODE")
    s = once(s, "if(!S.gp)S.gp={showPil:true,showCnt:false,intro:''};", "if(!S.gp)S.gp={showPil:true,showCnt:false,intro:''};}")
    # 8. start: blank slate, then sign in
    i = s.rindex("\nrender();\n</script>")
    s = s[:i] + ("\nif(API.on){S.adm={apps:[],gurus:[],log:[]};S.irum=null;S.gm=null;S.myGuru=null;S.app=null;S.fav=[];S.events=[];"
                 "S.dj={imported:0,tradition:0,records:[],active:null};document.documentElement.classList.add('api')}"
                 "\nrender();\nif(API.on)API.boot();\n</script>") + s[i + len("\nrender();\n</script>"):]
    # 8b. the Profile header shows the signed-in person, not the sample name
    s = once(s, '>R</div><div><b>Ravi (sample)</b><div class="sub" style="margin:0;font-size:14px">Vijayawada · Telugu</div>',
             '>${API.on&&API.me?esc((API.me.displayName||"S").slice(0,1).toUpperCase()):"R"}</div><div><b>${API.on&&API.me?esc(API.me.displayName||"Swami"):"Ravi (sample)"}</b>'
             '<div class="sub" style="margin:0;font-size:14px">${API.on&&API.me?esc(API.me.city||""):"Vijayawada"} · ${S.lang==="te"?"Telugu":"English"}</div>')
    # 8c. sharing starts switched off. The Swami turns on only what they choose.
    s = once(s, "(S.jn={code:'',found:null,invite:false,share:{p:true,n:true,o:false,i:false,h:false}})",
             "(S.jn={code:'',found:null,invite:false,share:API.on?{p:false,n:false,o:false,i:false,h:false}:{p:true,n:true,o:false,i:false,h:false}})")
    # 9. controls that only make sense for the sample data
    s = once(s, "</style>", "html.api #admexit,html.api #pundo,html.api #demoacc,html.api #invdemo,html.api #wdr,html.api #mkinv,"
             "html.api [data-gact$=':regen'],html.api [data-tk='invite']{display:none!important}</style>")
    return s


if __name__ == "__main__":
    src = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
    pathlib.Path(sys.argv[2]).write_text(inject(src), encoding="utf-8")
    print("wrote", sys.argv[2])
