# middleware.ts — magic link branch edits

Two surgical changes. Below: (1) the diff with line numbers so you can see exactly where they go, then (2) the full new file contents you can replace `middleware.ts` with wholesale.

## What changes

| Original line | Change |
|---|---|
| Line 45 — `const isAuthRoute = pathname === '/login' || pathname.startsWith('/auth/')` | Becomes a 4-line predicate that also accepts `/demo` |
| Line 51 — `if (isAuthenticated && pathname === '/login') {` | Adds `|| pathname === '/demo'` to the redirect-when-already-signed-in check |

Nothing else moves. Indentation, imports, cookie config, Supabase client, matcher — all untouched.

## Diff

```diff
@@ line 45 @@
-    const isAuthRoute = pathname === '/login' || pathname.startsWith('/auth/')
+    const isAuthRoute =
+      pathname === '/login' ||
+      pathname === '/demo' ||
+      pathname.startsWith('/auth/')

@@ line 51 @@
-    if (isAuthenticated && pathname === '/login') {
+    if (isAuthenticated && (pathname === '/login' || pathname === '/demo')) {
       return NextResponse.redirect(new URL('/', request.url))
     }
```

## Full new file (copy-paste this over `middleware.ts`)

```ts
import { tenantRegistry } from '@/lib/tenant/registry'
  import { TENANT_COOKIE } from '@/lib/tenant/resolve'
  import { createServerClient } from '@supabase/ssr'
  import { NextResponse, type NextRequest } from 'next/server'

  export async function middleware(request: NextRequest) {
    let response = NextResponse.next({ request })

    const tenantParam = request.nextUrl.searchParams.get('tenant')
    if (tenantParam && tenantRegistry[tenantParam]) {
      response.cookies.set(TENANT_COOKIE, tenantParam, {
        path: '/',
        sameSite: 'lax',
        httpOnly: false,
        maxAge: 60 * 60 * 24 * 30,
      })
    }

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (all) => {
            all.forEach(({ name, value }) => request.cookies.set(name, value))
            response = NextResponse.next({ request })
            all.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            )
          },
        },
      }
    )

    let isAuthenticated = false
    try {
      const { data: { user } } = await supabase.auth.getUser()
      isAuthenticated = !!user
    } catch {
      isAuthenticated = false
    }
    const { pathname } = request.nextUrl

    const isAuthRoute =
      pathname === '/login' ||
      pathname === '/demo' ||
      pathname.startsWith('/auth/')

    if (!isAuthenticated && !isAuthRoute) {
      return NextResponse.redirect(new URL('/login', request.url))
    }

    if (isAuthenticated && (pathname === '/login' || pathname === '/demo')) {
      return NextResponse.redirect(new URL('/', request.url))
    }

    return response
  }

  export const config = {
    matcher: [
      '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
  }
```

## After applying

```bash
npm run lint && npx tsc --noEmit
```

Both should be clean.

Note: I preserved the existing leading-2-space indentation from the original file. Don't "fix" it — that's an existing style quirk, and tightening it now would violate Surgical Changes (Ritual 3 / CLAUDE.md principle 3). It can be addressed in a separate cleanup branch if it ever matters.
