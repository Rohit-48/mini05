const css = `
.kz-game{position:fixed;inset:0;overflow:hidden;background:#0b0a14;color:#fff;user-select:none;-webkit-user-select:none;touch-action:none;
  font-family:"Hiragino Sans","Yu Gothic UI","Noto Sans JP","Segoe UI",system-ui,sans-serif;--accent:#ff5d8f;--font:"Hiragino Sans","Yu Gothic UI","Noto Sans JP","Segoe UI",system-ui,sans-serif;--ink:#17132b}
.kz-canvas,.kz-ui,.kz-fade{position:absolute;inset:0;width:100%;height:100%}
.kz-canvas{display:block}.kz-ui{pointer-events:none}.kz-ui button,.kz-ui .live{pointer-events:auto}
.kz-fade{pointer-events:none;background:#0b0a14;z-index:20}
.kz-error{position:absolute;inset:auto 24px 24px;padding:14px 18px;background:#7a1030;border-radius:8px;z-index:30;font-size:15px}
.kz-debug{position:absolute;right:10px;top:10px;margin:0;padding:8px 12px;background:#000a;font:12px/1.5 ui-monospace,monospace;border-radius:6px;z-index:25;pointer-events:none}
.kz-bar{position:relative;height:12px;background:#0a0718b0;transform:skewX(-24deg);overflow:hidden;box-shadow:0 0 0 2px #fff2}
.kz-bar i,.kz-bar b{position:absolute;inset:0;transform-origin:left}.kz-bar b{background:#fff;transition:transform .5s .15s}.kz-bar i{background:var(--c,var(--accent));transition:transform .08s}
.kz-float{position:absolute;left:0;top:0;font-weight:900;font-style:italic;pointer-events:none;white-space:nowrap;text-shadow:0 0 4px #17132b,2px 2px 0 #17132b,-1px -1px 0 #17132b;will-change:transform}
.kz-menu{position:absolute;inset:0;z-index:8;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:radial-gradient(#17132b99,#0b0a14e0);text-align:center;padding:20px}
.kz-menu h1{margin:0;font-size:clamp(34px,7vw,76px);font-weight:900;font-style:italic;letter-spacing:.02em;line-height:1.05;text-shadow:0 4px 0 var(--accent)}
.kz-menu p{margin:0 0 14px;color:#d9d3f0;font-size:15px;line-height:1.7;max-width:560px;white-space:pre-wrap}
.kz-menu button,.kz-choices button{appearance:none;border:0;cursor:pointer;font:700 17px/1.3 var(--font);color:#fff;background:#2a2450e6;padding:13px 34px;min-width:250px;transform:skewX(-12deg);transition:background .12s,translate .12s}
.kz-menu button.sel,.kz-choices button.sel{background:var(--accent);translate:8px 0}
.kz-touch{position:absolute;inset:0;z-index:5;touch-action:none}
.kz-stick{position:absolute;left:28px;bottom:34px;width:130px;height:130px;border-radius:50%;background:#fff2;border:2px solid #fff5}
.kz-stick i{position:absolute;left:37px;top:37px;width:56px;height:56px;border-radius:50%;background:#fff9}
.kz-buttons{position:absolute;right:22px;bottom:30px;width:190px;display:flex;flex-wrap:wrap-reverse;gap:12px;justify-content:flex-end}
.kz-buttons button{width:78px;height:78px;border-radius:50%;border:2px solid #fff7;background:#fff2;color:#fff;font:700 13px var(--font);touch-action:none}
.kz-buttons button.on{background:var(--accent)}
.kz-letterbox::before,.kz-letterbox::after{content:"";position:absolute;left:0;right:0;height:11%;background:#000;animation:kzbar .3s both}
.kz-letterbox::before{top:0}.kz-letterbox::after{bottom:0}@keyframes kzbar{from{height:0}}
.kz-cutin{position:absolute;left:-10%;right:-10%;top:32%;height:36%;overflow:hidden;transform:skewY(-6deg);border-block:6px solid #fff;background:linear-gradient(100deg,var(--cut,#ff5d8f),#17132b 75%);animation:kzcut var(--t,1s) both}
.kz-cutin canvas{position:absolute;right:14%;top:-34%;height:230%;transform:skewY(6deg);animation:kzcutin var(--t,1s) cubic-bezier(.1,.9,.6,1) both}
.kz-cutin span{position:absolute;left:16%;top:34%;font-size:clamp(30px,6vw,80px);font-weight:900;font-style:italic;text-shadow:4px 4px 0 #17132b;transform:skewY(6deg)}
@keyframes kzcut{0%{clip-path:inset(50% 0)}12%,85%{clip-path:inset(0)}100%{clip-path:inset(50% 0)}}
@keyframes kzcutin{from{translate:40% 0}to{translate:-4% 0}}
.kz-dialog{position:absolute;left:50%;bottom:max(26px,4vh);translate:-50% 0;width:min(900px,calc(100% - 36px));min-height:132px;padding:26px 34px 24px;background:#17132be8;border:2px solid #fff3;border-radius:6px 26px;z-index:2;pointer-events:auto;cursor:pointer;box-shadow:0 10px 40px #0007}
.kz-dialog .name{position:absolute;top:-19px;left:26px;padding:6px 26px;font-weight:800;font-size:17px;background:var(--name,var(--accent));transform:skewX(-14deg)}
.kz-dialog .name:empty{display:none}
.kz-dialog .text{font-size:clamp(16px,2.1vw,20px);line-height:1.75;min-height:3.5em;white-space:pre-wrap}
.kz-dialog .next{position:absolute;right:22px;bottom:12px;color:var(--accent);animation:kzbob .7s infinite alternate}@keyframes kzbob{to{translate:0 5px}}
.kz-choices{position:absolute;inset:0;padding-bottom:170px;box-sizing:border-box;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#0b0a1466;pointer-events:auto}
.kz-choices button{min-width:min(520px,86vw)}
.kz-stage{position:absolute;inset:0;overflow:hidden;background:#0b0a14}
.kz-stage .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:kzin .7s both}@keyframes kzin{from{opacity:0}}
.kz-stage .actor{position:absolute;bottom:0;height:94%;left:50%;translate:-50% 0;transition:left .45s,filter .3s,opacity .35s,transform .3s;animation:kzin .35s both}
.kz-stage .actor.dim{filter:brightness(.62) saturate(.8)}.kz-stage .actor.talk{transform:scale(1.015)}
.kz-stage .actor canvas{height:100%;display:block}
.kz-stage canvas.weather{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.kz-tools{position:absolute;top:14px;right:16px;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:7px;z-index:3}
.kz-tools button{border:0;background:#17132bcc;color:#fff;font:700 13px var(--font);padding:9px 15px;cursor:pointer;transform:skewX(-12deg)}
.kz-tools button.on,.kz-tools button:hover{background:var(--accent)}
.kz-log{position:absolute;inset:0;z-index:4;overflow:auto;padding:70px max(20px,calc(50% - 360px));background:#0b0a14ee;line-height:1.7;pointer-events:auto;user-select:text}
.kz-log b{color:var(--accent);margin-right:10px}
.kz-toast{position:absolute;top:70px;right:20px;background:var(--accent);padding:9px 20px;font-weight:700;transform:skewX(-12deg);animation:kztoast 1.8s both;z-index:6}@keyframes kztoast{0%{opacity:0;translate:30px 0}12%,80%{opacity:1;translate:0}100%{opacity:0}}
.kz-shake{animation:kzshake .4s}@keyframes kzshake{20%{translate:-12px 6px}40%{translate:10px -7px}60%{translate:-7px 4px}80%{translate:4px -2px}}
@media (prefers-reduced-motion:reduce){.kz-shake{animation:none}}
`;
export function installStyles() {
  if (document.getElementById('kaze-css')) return;
  const s = document.createElement('style'); s.id = 'kaze-css'; s.textContent = css; document.head.append(s);
}
