import {copyFileSync,mkdirSync} from "node:fs";
mkdirSync("public/pose/wasm",{recursive:true});
for(const variant of ["","_nosimd"])for(const ext of ["js","wasm"]){
 const name="vision_wasm"+variant+"_internal."+ext;
 copyFileSync("node_modules/@mediapipe/tasks-vision/wasm/"+name,"public/pose/wasm/"+name);
}
