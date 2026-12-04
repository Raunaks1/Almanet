const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/index-BEEZSvFg.js","assets/index-TY4gos83.js","assets/index-C5PVMk3E.css","assets/jszip.min-CvBnI0E4.js"])))=>i.map(i=>d[i]);
import{c as w,_ as y}from"./index-TY4gos83.js";import{h as k}from"./ResumePreview-Bepv2qy3.js";/**
 * @license lucide-react v1.27.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const P=[["path",{d:"M12 15V3",key:"m9g1x1"}],["path",{d:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",key:"ih7n3h"}],["path",{d:"m7 10 5 5 5-5",key:"brsn70"}]],C=w("download",P);/**
 * @license lucide-react v1.27.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const E=[["path",{d:"M21 12a9 9 0 1 1-6.219-8.56",key:"13zald"}]],G=w("loader-circle",E);/**
 * @license lucide-react v1.27.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const M=[["path",{d:"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8",key:"v9h5vc"}],["path",{d:"M21 3v5h-5",key:"1q7to0"}],["path",{d:"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16",key:"3uifl3"}],["path",{d:"M8 16H3v5",key:"1cv678"}]],V=w("refresh-cw",M);let g=null,x=null;async function T(){if(!g){g=await y(()=>import("./pdf-CXh85JJT.js"),[]);const{default:n}=await y(async()=>{const{default:a}=await import("./pdf.worker.min-DQrioYGG.js");return{default:a}},[]);g.GlobalWorkerOptions.workerSrc=n}return g}async function H(){return x||(x=await y(()=>import("./index-BEEZSvFg.js").then(o=>o.i),__vite__mapDeps([0,1,2,3]))),x}function L(o){const n=[];for(const a of o){const e=a.codePointAt(0)??0;e>=57344&&e<=63743||e>=65536&&e<=131069||e>=1048576&&e<=1114109||n.push(a)}return n.join("")}const R=/^[•●◦▪▫‣⁃–—−]+\s*/,j={ﬀ:"ff",ﬁ:"fi",ﬂ:"fl",ﬃ:"ffi",ﬄ:"ffl",ﬅ:"ft",ﬆ:"st"};function O(o){let n=o;for(const[a,e]of Object.entries(j))n=n.split(a).join(e);return n=n.replace(/\u00a0/g," "),n=L(n),n}function B(o){if(o.length===0)return[];const n=o.map(t=>{const i=O(t.str);if(!i.trim())return null;const r=t.transform||[0,0,0,0,0,0],d=r[4],m=r[5],s=Math.abs(t.transform&&t.transform[3]||t.height||10),l=t.width||i.trim().length*.6*s;return{text:i,x:d,y:m,fontHeight:s,advance:l,hasEOL:!!t.hasEOL}}).filter(Boolean);n.sort((t,i)=>{const r=t.y-i.y;return Math.abs(r)>1?r:t.x-i.x});const a=[];let e=null,f=null;const h=()=>{if(!e)return;(f!==null?e.y-f:0)>e.fontHeight*1.5&&a.push({text:"",y:f??e.y,fontHeight:e.fontHeight,lastX:e.lastX}),a.push(e),f=e.y};for(const t of n)if(e===null||t.hasEOL||e!==null&&t.y-e.y>e.fontHeight*.6)h(),e={text:t.text.trim(),y:t.y,fontHeight:t.fontHeight,lastX:t.x+t.advance};else{if(!e)continue;const r=t.x-e.lastX,d=e.fontHeight*.15,m=r>d?" ":"";e.text=e.text+m+t.text.trim(),e.lastX=t.x+t.advance}h();const p=a.map(t=>({text:t.text,x:t.lastX-t.text.length*.6*t.fontHeight,y:t.y}));for(let t=0;t<p.length-1;t+=1){const i=p[t],r=p[t+1];i.text.endsWith("-")&&/^[a-z]/.test(r.text.trim())&&(i.text=i.text.slice(0,-1)+r.text.trim(),p.splice(t+1,1),t-=1)}return p}async function b(o){const n=await T(),a=await o.arrayBuffer(),e=await n.getDocument({data:a}).promise,f=[];for(let h=1;h<=e.numPages;h+=1){const i=(await(await e.getPage(h)).getTextContent()).items,r=B(i).filter(s=>s.text.length>0);let d=[r];if(r.length>=4){const s=r.map(c=>c.x).sort((c,u)=>c-u),l=[];for(let c=1;c<s.length;c+=1)l.push(s[c]-s[c-1]);l.sort((c,u)=>u-c);const _=l[0],v=l[Math.floor(l.length/2)]||1;if(_>v*3&&_>60){const c=(s[Math.floor(s.length/2-1)]+s[Math.floor(s.length/2)])/2;d=[r.filter(u=>u.x<c),r.filter(u=>u.x>=c)]}}const m=d.map(s=>s.map(l=>l.text).join(`
`)).join(`
`);f.push(m)}return f.join(`

`)}async function D(o){const n=await H(),a=await o.arrayBuffer(),{value:e}=await n.extractRawText({arrayBuffer:a});return e.replace(/\r\n/g,`
`).replace(/\r/g,`
`)}function I(o){return o.split(`
`).map(n=>n.replace(/[ \t\u00a0]+/g," ").trim()).join(`
`).replace(/\n{3,}/g,`

`).trim()}function U(o){return o.split(`
`).map(n=>{let a=L(n);return a=a.replace(R,"• "),a}).join(`
`)}async function $(o){const n=o.name.slice(o.name.lastIndexOf(".")).toLowerCase();try{let a="";if(n===".pdf")a=await b(o);else if(n===".docx")a=await D(o);else return"";return U(I(a))}catch{return""}}async function z(o){const n=await k(o),a=await fetch(n);if(!a.ok)throw new Error(`Failed to fetch resume: ${a.status} ${a.statusText}`);return a.arrayBuffer()}export{C as D,G as L,V as R,$ as e,z as f,T as l};
