export const style = `
.th-inn,.th-inn *{box-sizing:border-box}
.th-inn{position:relative;width:800px;height:560px;overflow:hidden;color:#fff2d5;font:700 18px/1.35 system-ui,sans-serif;isolation:isolate;user-select:none}
.th-inn svg{display:block;pointer-events:none;overflow:visible}
.th-inn button{position:absolute;margin:0;padding:0;border:0;background:none;cursor:pointer;color:inherit;font:inherit;outline-offset:2px;touch-action:none}
.th-inn button:focus-visible{outline:3px solid #fff9b0}
.th-inn .th-door{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;width:57px;height:85px;border-radius:29px 29px 8px 8px;background:repeating-linear-gradient(90deg,#813a2133 0 2px,transparent 2px 12px),linear-gradient(#db8344,#9c4927);border:3px solid #512824;box-shadow:inset 0 0 0 2px #eda353,0 4px 0 #48231e,0 0 14px #ff9c4733;font-size:16px;text-shadow:0 2px 2px #652d1a;transition:transform .17s,filter .17s}
.th-inn .th-door:disabled{background:#5c392d;color:#c59970;box-shadow:inset 0 0 0 2px #7a503c;cursor:default}
.th-inn .th-door[data-eligible]{background:linear-gradient(#68c88d,#23654e);box-shadow:inset 0 0 0 2px #aeffb5,0 0 15px #76ff96;transform:translateY(-2px);text-shadow:0 1px #114535}
.th-inn .th-door[data-eligible]:hover{transform:scale(1.09);filter:brightness(1.18)}
.th-inn .th-row{left:93px;width:353px;height:115px;border:2px dashed #ffdf86a8;border-radius:18px}
.th-inn .th-see{width:80px;height:99px;border-radius:19px;cursor:help}
.th-inn :is(.th-row,.th-see):hover{background:#fff8ab18;outline:2px solid #ffda80}
.th-inn .th-preview,.th-inn .th-delta,.th-inn .th-hint{display:none}
.th-inn .th-delta{position:absolute;top:-19px;left:9px;width:34px;border-radius:14px;color:#203a2c;background:#fff4b3;box-shadow:0 2px 5px #361b24;text-shadow:none;font-size:15px}
.th-inn .th-lobby{position:absolute;left:546px;top:0;width:242px;height:560px;text-align:center}
.th-lobby strong{display:block;padding:26px 0 0 53px;font:900 23px/1.35 system-ui,sans-serif;letter-spacing:2px;text-shadow:0 3px 2px #0a252a;color:#ffdc95}
.th-inn .th-lobby button[data-drag]{left:3px;width:236px;height:103px;display:flex;align-items:center;gap:1px;background:linear-gradient(155deg,#fff4cf,#f5c482);color:#633526;border:3px solid #a8693d;border-radius:50px 19px 19px 50px;box-shadow:inset 0 0 0 3px #ffefb6,0 5px 0 #5b3126,0 10px 14px #001e2388;transition:transform .18s}
.th-lobby button[data-drag] span{font-size:16px;line-height:1.6;white-space:nowrap;text-align:left}
.th-lobby button[data-drag] b{display:block;font-size:23px;letter-spacing:2px;color:#3b3128}
.th-inn .th-lobby button[data-drag]:hover{transform:translateX(-4px)}
.th-inn .th-lobby button[data-chosen],.th-inn .th-row[data-chosen]{outline:4px solid #9afd9f;box-shadow:0 0 24px #8ffe8b99;transform:translateY(-3px);background-color:#fff49f1c}
.th-last,.th-next,.th-tips{position:absolute;left:0;width:100%;text-shadow:0 2px 1px #10292c}
.th-last{top:221px;line-height:1.7}
.th-next{top:320px;font-size:17px;letter-spacing:2px;color:#ffdfac}
.th-next div{display:flex;flex-wrap:wrap;justify-content:center;padding:4px 8px;row-gap:3px}
.th-tips{top:467px;font-weight:600;line-height:1.7;font-size:17px;color:#ddf4d3;border-top:2px solid #92bc8c69;padding:8px}
.th-late{margin-top:20px;display:flex;align-items:center;flex-direction:column}
.th-late b{font-size:22px;color:#ffda94}
.th-late p{font-weight:600;font-size:17px;line-height:1.6;margin:11px 0 19px}
.th-late div{display:flex;align-items:center;gap:8px;width:178px;font-size:17px;margin-bottom:4px}
.th-inn .th-late button{bottom:27px;left:25px;background:linear-gradient(#ffdb82,#f19b4c);width:192px;height:53px;border-radius:28px;color:#4f2c22;box-shadow:inset 0 0 0 3px #ffdf9d,0 5px 0 #7e4025;font-size:21px}
.th-inn .th-late button:hover{filter:brightness(1.15)}
.th-fire{animation:th-glint 3s infinite alternate ease-in-out}
.th-snore{animation:th-ring 1.95s ease-out infinite}
.th-slide{animation:th-move .42s ease-out both}
.th-pop{animation:th-arrive .65s ease-out both}
.th-breathe{animation:th-bob 2.7s ease-in-out infinite}
.th-demo{animation:th-demo 2.4s infinite}
.th-insert{animation:th-insert 2.4s infinite}
@keyframes th-insert{0%,14%,100%{transform:translateX(-24px);opacity:0}40%,83%{transform:translateX(0);opacity:1}}
@keyframes th-demo{0%,14%,100%{transform:translateX(0)}40%,83%{transform:translateX(32px)}}
@keyframes th-bob{50%{transform:translateY(-3px)}}
@keyframes th-ring{0%{transform:scale(.84);opacity:0}25%{opacity:1}100%{transform:scale(1.48);opacity:0}}
@keyframes th-glint{from{opacity:.15}to{opacity:.86;transform:translateY(-7px)}}
@keyframes th-move{0%{transform:translateX(var(--th-dx));opacity:.3}80%{transform:translateY(-4px)}}
@keyframes th-arrive{0%,30%{transform:translateY(20px) scale(.4);opacity:0}63%{transform:scale(1.55)}100%{transform:scale(1)}}
@media(prefers-reduced-motion:reduce){.th-inn *{animation:none;transition:none}.th-demo{transform:translateX(32px)}}
`;
