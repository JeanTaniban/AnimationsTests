import {packFrame} from "./face-data.mjs";
const vendor=new URL("./vendor/face/",import.meta.url);
export async function makeFaceEngine(delegate="GPU"){
 const {FilesetResolver,FaceLandmarker}=await import(new URL("vision_bundle.mjs",vendor).href);
 const files=await FilesetResolver.forVisionTasks(new URL("wasm",vendor).href);
 const options={runningMode:"VIDEO",numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true,minFaceDetectionConfidence:.5,minFacePresenceConfidence:.5,minTrackingConfidence:.5};
 const create=d=>FaceLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:new URL("face_landmarker.task",vendor).href,delegate:d}});
 let engine;try{engine=await create(delegate);}catch(e){if(delegate==="CPU")throw e;engine=await create("CPU");}
 return {sample(frame,t,stamp){return packFrame(engine.detectForVideo(frame,stamp),t);},close(){engine.close();}};
}
