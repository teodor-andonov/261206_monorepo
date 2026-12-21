// Ordinary JSON documents, separate from the optional Archbook fixture.
export const demos=[
 {id:'settings',name:'Application settings',value:{name:'Studio',version:1,enabled:true,theme:{mode:'system',accent:'#777777',fontSize:13},viewport:{camera:{position:[12.5,8,6],target:[0,0,0]},grid:true,units:'mm'},export:{formats:['json','step','3dm'],folder:null},notes:'Local configuration\nNo schema required.'}},
 {id:'objects',name:'Object collection',value:[{id:'panel-01',type:'facade',width:1500,material:{name:'Aluminium',color:'#bababa'},tags:['north','A'],reviewed:true},{id:'panel-02',type:'facade',width:1250,material:{name:'Glass',opacity:0.6},tags:[],reviewed:false},{id:'panel-03',type:'facade',width:null,material:null,tags:['review']}]},
 {id:'nested',name:'Nested document',value:{title:'Design study',blocks:[{type:'heading',text:'Facade options'},{type:'group',children:[{type:'text',text:'Compare module widths.'},{type:'table',rows:[['Option','Width'],['A',1500],['B',1200]]}]}],metadata:{authors:['Studio'],published:false,revision:3}}},
 {id:'mixed',name:'Mixed values and edge cases',value:{string:'hello',number:3.14159,integer:-42,boolean:false,nothing:null,emptyObject:{},emptyArray:[],mixed:[1,'two',false,null,{nested:[[],{}]}],'':'Empty property name','with.dot':'literal key','a/b~c':'escaped pointer characters',multiline:'Line 1\nLine 2'}},
 {id:'array',name:'Root array',value:[1,'text',true,null,{a:[1,2]},[]]},
 {id:'scalar',name:'Root scalar',value:'A JSON document can be a single string.'},
 {id:'null',name:'Root null',value:null}
];
