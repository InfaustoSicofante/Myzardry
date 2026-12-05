import sys
m=[l for l in sys.stdin.read().split('\n') if l]
H=len(m);W=len(m[0]);assert all(len(r)==W for r in m),[len(r) for r in m]
D8=[(0,-1),(1,-1),(1,0),(1,1),(0,1),(-1,1),(-1,0),(-1,-1)]
diag=lambda c:c in '\\/'
def ok(x,y,d):
    dx,dy=D8[d];nx,ny=x+dx,y+dy;a=m[y][x];b=m[ny][nx]
    if b=='#':return False
    if d%2==0: return not diag(a) and not diag(b)
    t='\\' if dx*dy>0 else '/'
    if diag(b): return b==t and (a==t or not diag(a))
    return a==t
for y in range(H):
  for x in range(W):
    if diag(m[y][x]):
      for dx,dy in [(0,1),(0,-1),(1,0),(-1,0)]:
        assert m[y+dy][x+dx]=='#',('orth not rock',x,y)
s=(1,1);seen={s};q=[s]
while q:
  x,y=q.pop()
  for d in range(8):
    if ok(x,y,d):
      n=(x+D8[d][0],y+D8[d][1])
      if n not in seen:seen.add(n);q.append(n)
un=[(x,y,m[y][x]) for y in range(H) for x in range(W) if m[y][x]!='#' and (x,y) not in seen]
print('unreachable',un)
