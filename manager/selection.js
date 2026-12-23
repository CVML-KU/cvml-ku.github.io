// Keep equal dates in the order chosen by the editor. Unknown months follow known ones.
export function newestFirst(a,b){
  return b.year-a.year || (b.month||0)-(a.month||0);
}
