// A rotation or a change of split-screen width invalidates the old keyboard baseline.
export function viewportState(previous:{width:number;baseline:number},width:number,height:number,focused:boolean){
 const baseline=!focused||Math.abs(previous.width-width)>32?height:Math.max(previous.baseline,height);
 return {width,baseline,keyboard:focused&&baseline-height>120};
}
