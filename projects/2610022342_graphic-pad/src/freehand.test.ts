import { expect,it } from 'vitest';
import { simplifyStroke } from './freehand';
it('reduces subpixel noise while retaining endpoints and intentional corners',()=>{
  const points=[{x:0,y:0},{x:1,y:.1},{x:2,y:-.1},{x:3,y:0},{x:3,y:5}];
  const result=simplifyStroke(points,.5);expect(result).toEqual([{x:0,y:0},{x:3,y:0},{x:3,y:5}]);expect(points).toHaveLength(5);
});
