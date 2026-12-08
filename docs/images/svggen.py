# 구성도 원본. 실행: python3 docs/images/svggen.py → architecture.svg, sync.svg 갱신
# 좌표를 직접 지정(자동 배치 없음). 라이트·다크는 CSS light-dark()로 처리
import os
HERE = os.path.dirname(os.path.abspath(__file__))
STYLE = """<style>
svg{color-scheme:light dark;font-family:Pretendard,'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',system-ui,sans-serif}
.bg{fill:light-dark(#ffffff,#0d1117)}
.band{fill:light-dark(#f4f6f8,#161b22)}
.box{fill:light-dark(#ffffff,#0d1117);stroke:light-dark(#8c959f,#5a636d);stroke-width:1}
.loc{fill:light-dark(#ffffff,#0d1117);stroke:light-dark(#8c959f,#5a636d);stroke-width:1;stroke-dasharray:4 3}
.ext{fill:none;stroke:light-dark(#aab1b9,#4a525b);stroke-width:1;stroke-dasharray:4 3}
.gate{fill:light-dark(#ffffff,#0d1117);stroke:light-dark(#1f2328,#e6edf3);stroke-width:2.5}
.h{font-size:15px;font-weight:700;fill:light-dark(#1f2328,#e6edf3)}
.hs{font-size:13px;fill:light-dark(#59636e,#9198a1)}
.t{font-size:14.5px;font-weight:700;fill:light-dark(#1f2328,#e6edf3)}
.s{font-size:12.5px;fill:light-dark(#59636e,#9198a1)}
.l{font-size:12.5px;fill:light-dark(#3d444d,#c9d1d9)}
.la{font-size:12.5px;font-weight:700;fill:light-dark(#2457a6,#79a6f2)}
.c{text-anchor:middle}
.w{fill:none;stroke:light-dark(#6e7781,#7d8590);stroke-width:1.25}
.wd{stroke-dasharray:4 3}
.a{fill:none;stroke:light-dark(#2457a6,#79a6f2);stroke-width:3}
.pill{fill:light-dark(#ffffff,#0d1117);stroke:light-dark(#2457a6,#79a6f2);stroke-width:1.25}
.pillw{fill:light-dark(#ffffff,#0d1117);stroke:none}
.life{stroke:light-dark(#d0d7de,#30363d);stroke-width:1.25;stroke-dasharray:3 4}
.mk{fill:light-dark(#6e7781,#7d8590)}
.mka{fill:light-dark(#2457a6,#79a6f2)}
</style>"""
DEFS = """<defs>
<marker id="{p}w" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,1L9,5L0,9z" class="mk"/></marker>
<marker id="{p}a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="mka"/></marker>
</defs>"""

def box(x,y,w,h,title,lines,cls='box'):
    cx=x+w/2; out=[f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" class="{cls}"/>']
    n=len(lines); top=y+h/2-(n*17)/2+4
    out.append(f'<text x="{cx}" y="{top}" class="t c">{title}</text>')
    for i,l in enumerate(lines): out.append(f'<text x="{cx}" y="{top+20+i*17}" class="s c">{l}</text>')
    return '\n'.join(out)

def pill(x,y,text,accent=True,w=None):
    w=w or (len(text)*8.6+20)
    cls='pill' if accent else 'pillw'; tc='la' if accent else 'l'
    return f'<rect x="{x-w/2}" y="{y-12}" width="{w}" height="24" rx="12" class="{cls}"/><text x="{x}" y="{y+4.5}" class="{tc} c">{text}</text>'

def arch():
    W,H=1120,664; p='ar'
    o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="Oh Right! 3-tier 구성도: 표현 계층(보호자 폰 PWA), 애플리케이션 계층(Firebase Hosting, Authentication, Security Rules), 데이터 계층(Cloud Firestore), CI/CD(GitHub Actions)">',STYLE,DEFS.replace('{p}',p),f'<rect width="{W}" height="{H}" class="bg"/>']
    BX=224; BW=880; S=[264,544,824]; SW=240
    bands=[(84,176,'1  표현 계층 · Presentation','보호자 폰 N대 · iOS Safari, Android Chrome · 홈 화면 설치'),
           (280,176,'2  애플리케이션 계층 · Application','자체 서버 없음 · Firebase 관리형 · Spark 무료'),
           (476,172,'3  데이터 계층 · Data','NoSQL 문서 DB · 예약 백업 없음(Spark 제한)')]
    for y,h,t,sub in bands:
        o.append(f'<rect x="{BX}" y="{y}" width="{BW}" height="{h}" rx="10" class="band"/>')
        ex = BX+BW-24 if y<200 else 916
        o.append(f'<text x="{BX+24}" y="{y+28}" class="h">{t}</text><text x="{ex}" y="{y+28}" class="hs" text-anchor="end">{sub}</text>')
    # CI column
    o.append(f'<rect x="16" y="84" width="184" height="564" rx="10" class="band"/><text x="40" y="112" class="h">CI/CD · GitHub</text>')
    o.append(box(28,128,160,80,'GitHub 저장소',['TypeScript 소스','PR 리뷰']))
    o.append(box(28,324,160,80,'GitHub Actions',['Node 22 · Vitest','Playwright · Emulator']))
    o.append(f'<path d="M108,208 V324" class="w" marker-end="url(#{p}w)"/>')
    o.append('<text x="40" y="520" class="l">PR</text><text x="40" y="540" class="s">단위·규칙·E2E·빌드</text>')
    o.append('<text x="40" y="572" class="l">main 반영</text><text x="40" y="592" class="s">테스트 후 자동 배포</text>')
    # external
    o.append(box(264,16,114,52,'NFC·QR 스티커',[],'ext').replace('class="t c"','class="l c"'))
    o.append(box(390,16,114,52,'폰 캘린더',[],'ext').replace('class="t c"','class="l c"'))
    # tier 1
    o.append(box(S[0],128,SW,80,'PWA 화면',['React 19 · TypeScript 7','Vite 8 · Service Worker']))
    o.append(box(S[1],128,SW,80,'데이터 접근',['src/data/repo.ts','Firebase JS SDK 13']))
    o.append(box(S[2],128,SW,80,'로컬 저장소',['IndexedDB 오프라인 캐시','localStorage outbox'],'loc'))
    # tier 2
    o.append(box(S[0],324,SW,80,'Firebase Hosting',['정적 파일 · CDN','HTTPS · 보안 헤더']))
    o.append(box(S[1],324,SW,80,'Firebase Authentication',['익명 로그인','uid 발급']))
    o.append(box(S[2],324,SW,80,'Security Rules',['firestore.rules','권한 · 입력 검증 · 서버 시각'],'gate'))
    # tier 3 cylinder
    cx=944; x0=824; x1=1064; yt=528; yb=616; ry=12
    o.append(f'<path d="M{x0},{yt} V{yb} A120,{ry} 0 0 0 {x1},{yb} V{yt}" class="box"/><ellipse cx="{cx}" cy="{yt}" rx="120" ry="{ry}" class="box"/>')
    o.append(f'<text x="{cx}" y="{yt+36}" class="t c">Cloud Firestore</text><text x="{cx}" y="{yt+56}" class="s c">컬렉션 13개 · 실시간 리스너</text><text x="{cx}" y="{yt+73}" class="s c">팀 · 아이 · 약 · 투약 기록</text>')
    # thin wires
    w=lambda d,dash=False,both=False: f'<path d="{d}" class="w{" wd" if dash else ""}" marker-end="url(#{p}w)"{f" marker-start=\"url(#{p}w)\"" if both else ""}/>'
    o.append(w('M321,68 V128'))
    o.append(w('M447,128 V68',dash=True))
    o.append(w('M504,168 H544')); o.append(w('M784,168 H824'))
    o.append(w('M384,324 V208')); o.append('<text x="392" y="244" class="l">앱 파일</text>')
    o.append(w('M624,208 V324')); o.append('<text x="614" y="244" class="l" text-anchor="end">로그인 · uid</text>')
    o.append(w('M200,352 H264')); o.append('<text x="232" y="344" class="l c">배포</text>')
    o.append(w('M200,388 H236 V436 H864 V404')); o.append('<text x="560" y="428" class="l c">규칙 배포</text>')
    # accent path
    o.append(f'<path d="M704,208 V244 H944 V324" class="a" marker-start="url(#{p}a)" marker-end="url(#{p}a)"/>')
    o.append(f'<path d="M944,404 V516" class="a" marker-start="url(#{p}a)" marker-end="url(#{p}a)"/>')
    o.append(pill(838,244,'① 쓰기 · 실시간 구독'))
    o.append(pill(944,466,'② 통과 시 저장 · 변경 알림'))
    o.append('</svg>'); return '\n'.join(o)

def sync():
    W,H=960,430; p='sy'
    o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="두 폰 사이 기록 전달 순서: A 폰 outbox 저장, 쓰기 요청, 규칙 검사, 저장, 저장 확인, B 폰 실시간 전달">',STYLE,DEFS.replace('{p}',p),f'<rect width="{W}" height="{H}" class="bg"/>']
    groups=[(16,312,'보호자 A 폰'),(344,384,'Firebase'),(744,200,'보호자 B 폰')]
    for x,w_,t in groups:
        o.append(f'<rect x="{x}" y="16" width="{w_}" height="{H-32}" rx="10" class="band"/><text x="{x+20}" y="42" class="h">{t}</text>')
    L=[(100,'앱','box'),(260,'outbox','loc'),(456,'Security Rules','gate'),(632,'Firestore','box'),(844,'앱','box')]
    for x,t,c in L:
        o.append(f'<rect x="{x-68}" y="58" width="136" height="40" rx="6" class="{c}"/><text x="{x}" y="83" class="t c">{t}</text>')
        o.append(f'<path d="M{x},98 V{H-28}" class="life"/>')
    def msg(y,x1,x2,n,text,acc=False,dash=False,anchor='c'):
        cls='a' if acc else ('w wd' if dash else 'w'); m=f'{p}a' if acc else f'{p}w'
        s=f'<path d="M{x1},{y} H{x2 + (-4 if x2>x1 else 4)}" class="{cls}" marker-end="url(#{m})"/>'
        tx=(x1+x2)/2
        s+=f'<text x="{tx}" y="{y-10}" class="{"la" if acc else "l"} c">{n}  {text}</text>'
        return s
    o.append(msg(136,100,260,'1','폰에 먼저 저장'))
    o.append(msg(186,100,456,'2','doses/{id} 쓰기 요청',acc=True))
    o.append(f'<path d="M456,214 h44 v26 h-40" class="w" marker-end="url(#{p}w)"/><text x="510" y="232" class="l">3  팀원 · 본인 이름 확인</text>')
    o.append(msg(286,456,632,'4','통과 시 저장',acc=True))
    o.append(msg(336,632,100,'5','저장 확인 → outbox에서 삭제',dash=True))
    o.append(msg(386,632,844,'6','실시간 전달 · 목표 3초',acc=True))
    o.append('</svg>'); return '\n'.join(o)

open(os.path.join(HERE,'architecture.svg'),'w').write(arch())
open(os.path.join(HERE,'sync.svg'),'w').write(sync())
