"""file-graph config for hsh_budgetbook. Regenerate: python3 tools/file-graph/build.py"""
import sys
from ana import ROOT, Repo, render, stats, storage_tokens


def ctx(p):
    if p.startswith("src/dashboard/"): return "대시보드 페이지"
    if p.startswith("src/util/"): return "순수 함수 (util)"
    if p.startswith("src/"): return "가계부 페이지"
    if p.startswith("supabase/"): return "Supabase 마이그레이션"
    if p.endswith(".html"): return "HTML 진입점"
    return "빌드·배포"

r = Repo(ROOT, include=["src/*", "src/*/*", "src/*/*/*", "*.html", "vite.config.ts", ".github/workflows/*", "supabase/migrations/*", ".env.example"],
         exclude=["*.test.ts", "src/vite-env.d.ts"], ctx=ctx)
r.js_imports()
r.html_scripts()
V = r.via_add
V("load", "build input", "vite.config.ts", r"index.html'\)", "index.html", None)
V("load", "build input", "vite.config.ts", r"dashboard.html'\)", "dashboard.html", None)
V("load", "npm run build", ".github/workflows/deploy.yml", r"npm run build", "vite.config.ts", None, "GitHub Pages 배포")
V("storage", "VITE_SUPABASE_*", ".env.example", None, "src/config.ts", r"import.meta.env", "빌드 때 넣는 환경 변수")
res = storage_tokens(r,
    write_rxs=[r"create table if not exists public\.(\w+)", r"create or replace function public\.(\w+)"],
    read_rxs=[r"\.from\('(\w+)'\)", r"\.rpc\('(\w+)'", r"(?i)\bfrom\s+public\.(\w+)"],
    label="public.{}", note="마이그레이션이 만든 테이블·함수를 사용")
r.shared()

data = r.data(
    title="hsh_budgetbook",
    summary="수입과 지출을 기록하는 가계부 웹 앱. Vite가 `index.html`(가계부)과 `dashboard.html`(3D 대시보드) 두 페이지를 빌드하고, 데이터는 Supabase(Postgres + RLS)에 저장한다. 저장소 선은 마이그레이션이 만든 테이블·함수를 어느 파일이 쓰는지 보여 준다.",
    contexts={},
    findings=[
        "Supabase 접근(`.from(...)`, `.rpc(...)`)이 모두 `src/api.ts` 한 파일에 모여 있다. 화면 코드는 테이블 이름을 직접 쓰지 않는다.",
        "`rename_category` 함수가 `create_categories`와 `create_budgets` 두 마이그레이션에 모두 `create or replace`로 정의되어 있다. 뒤의 정의가 앞의 것을 덮어쓰므로, 지금 동작하는 정의는 `create_budgets` 쪽이다.",
        "`cairn_export_notes` 마이그레이션은 다른 저장소(cairn)가 노트를 가져가도록 만든 함수와 `cairn_export_config` 테이블을 둔다. 이 저장소의 코드에서는 쓰지 않는다.",
        f"마이그레이션으로 만들었지만 이 저장소 코드에서 읽는 곳이 없는 것: {', '.join('`'+x+'`' for x in res['written_only']) or '없음'}.",
    ],
    method="대상: `src/`, HTML 진입점, `vite.config.ts`, 배포 워크플로, `supabase/migrations/`(단위 테스트 `*.test.ts` 제외). TypeScript `import`, 이름 참조, 테이블·함수 생성(`create table`, `create function`)과 사용(`.from`, `.rpc`, SQL `from`)은 자동으로 찾았다. 컬럼을 추가하는 `alter table`은 선으로 그리지 않았다.",
)
render(data)
print(stats(data)); print(res)
