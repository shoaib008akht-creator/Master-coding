/*
 * Master Coding Offline IDE v4.0 — Real PUC-Rio Lua 5.4.7 JNI Adapter
 * Security: 64 MB memory cap, instruction-count timeout hook, output cap,
 * sandboxed os.execute/io.popen disabled.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"

#ifdef __ANDROID__
#include <jni.h>
#endif

#define MC_MAX_MEM    (64UL * 1024UL * 1024UL)
#define MC_MAX_OUTPUT (1024UL * 1024UL)

typedef struct {
    size_t mem_used;
    size_t mem_limit;
    double deadline_ms;
    int timed_out;
    char *out_buf;
    size_t out_len;
    size_t out_cap;
    const char *stdin_buf;
    size_t stdin_pos;
    size_t stdin_len;
    int truncated;
} McLuaCtx;

static double mc_now_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1000000.0;
}

static void *mc_lua_alloc(void *ud, void *ptr, size_t osize, size_t nsize) {
    McLuaCtx *ctx = (McLuaCtx *)ud;
    if (nsize == 0) {
        if (ptr) ctx->mem_used = (ctx->mem_used >= osize) ? (ctx->mem_used - osize) : 0;
        free(ptr);
        return NULL;
    }
    size_t old_sz = ptr ? osize : 0;
    if (nsize > old_sz && (ctx->mem_used + (nsize - old_sz)) > ctx->mem_limit) {
        return NULL;
    }
    void *nptr = realloc(ptr, nsize);
    if (!nptr) return NULL;
    if (nsize >= old_sz) ctx->mem_used += (nsize - old_sz);
    else ctx->mem_used = (ctx->mem_used >= (old_sz - nsize)) ? (ctx->mem_used - (old_sz - nsize)) : 0;
    return nptr;
}

static void mc_append(McLuaCtx *ctx, const char *s, size_t len) {
    if (!s || len == 0 || ctx->truncated) return;
    if (ctx->out_len >= MC_MAX_OUTPUT) {
        ctx->truncated = 1;
        return;
    }
    if (ctx->out_len + len > MC_MAX_OUTPUT) {
        len = MC_MAX_OUTPUT - ctx->out_len;
        ctx->truncated = 1;
    }
    size_t need = ctx->out_len + len + 64;
    if (need > ctx->out_cap) {
        size_t ncap = ctx->out_cap ? ctx->out_cap * 2 : 4096;
        while (ncap < need) ncap *= 2;
        if (ncap > MC_MAX_OUTPUT + 128) ncap = MC_MAX_OUTPUT + 128;
        char *nb = (char *)realloc(ctx->out_buf, ncap);
        if (!nb) return;
        ctx->out_buf = nb;
        ctx->out_cap = ncap;
    }
    memcpy(ctx->out_buf + ctx->out_len, s, len);
    ctx->out_len += len;
    ctx->out_buf[ctx->out_len] = '\0';
}

static void mc_timeout_hook(lua_State *L, lua_Debug *ar) {
    (void)ar;
    McLuaCtx *ctx = NULL;
    lua_getallocf(L, (void **)&ctx);
    if (ctx && ctx->deadline_ms > 0.0 && mc_now_ms() > ctx->deadline_ms) {
        ctx->timed_out = 1;
        luaL_error(L, "Execution timeout exceeded");
    }
}

static McLuaCtx *mc_get_ctx(lua_State *L) {
    McLuaCtx *ctx = NULL;
    lua_getallocf(L, (void **)&ctx);
    return ctx;
}

static int mc_lua_print(lua_State *L) {
    McLuaCtx *ctx = mc_get_ctx(L);
    int n = lua_gettop(L);
    for (int i = 1; i <= n; i++) {
        size_t l = 0;
        const char *s = luaL_tolstring(L, i, &l);
        if (i > 1) mc_append(ctx, "\t", 1);
        mc_append(ctx, s, l);
        lua_pop(L, 1);
    }
    mc_append(ctx, "\n", 1);
    return 0;
}

static int mc_lua_io_write(lua_State *L) {
    McLuaCtx *ctx = mc_get_ctx(L);
    int n = lua_gettop(L);
    for (int i = 1; i <= n; i++) {
        size_t l = 0;
        const char *s = luaL_tolstring(L, i, &l);
        mc_append(ctx, s, l);
        lua_pop(L, 1);
    }
    return 0;
}

static int mc_lua_io_read(lua_State *L) {
    McLuaCtx *ctx = mc_get_ctx(L);
    if (!ctx || !ctx->stdin_buf || ctx->stdin_pos >= ctx->stdin_len) {
        lua_pushnil(L);
        return 1;
    }
    const char *mode = luaL_optstring(L, 1, "l");
    if (strcmp(mode, "*a") == 0 || strcmp(mode, "a") == 0) {
        lua_pushlstring(L, ctx->stdin_buf + ctx->stdin_pos, ctx->stdin_len - ctx->stdin_pos);
        ctx->stdin_pos = ctx->stdin_len;
        return 1;
    }
    size_t start = ctx->stdin_pos;
    size_t end = start;
    while (end < ctx->stdin_len && ctx->stdin_buf[end] != '\n') end++;
    size_t push_end = end;
    if (push_end > start && ctx->stdin_buf[push_end - 1] == '\r') push_end--;
    lua_pushlstring(L, ctx->stdin_buf + start, push_end - start);
    ctx->stdin_pos = (end < ctx->stdin_len) ? (end + 1) : end;
    return 1;
}

static int mc_lua_blocked(lua_State *L) {
    return luaL_error(L, "Operation disabled in sandboxed Android Lua runtime");
}

static void mc_json_escape(const char *src, char **dst, size_t *len, size_t *cap) {
    if (!src) return;
    for (const unsigned char *p = (const unsigned char *)src; *p; p++) {
        char tmp[8];
        const char *rep = NULL;
        size_t rlen = 0;
        switch (*p) {
            case '"': rep = "\\\""; rlen = 2; break;
            case '\\': rep = "\\\\"; rlen = 2; break;
            case '\b': rep = "\\b"; rlen = 2; break;
            case '\f': rep = "\\f"; rlen = 2; break;
            case '\n': rep = "\\n"; rlen = 2; break;
            case '\r': rep = "\\r"; rlen = 2; break;
            case '\t': rep = "\\t"; rlen = 2; break;
            default:
                if (*p < 0x20) {
                    snprintf(tmp, sizeof(tmp), "\\u%04x", *p);
                    rep = tmp; rlen = 6;
                } else {
                    tmp[0] = (char)*p; rep = tmp; rlen = 1;
                }
        }
        if (*len + rlen + 2 > *cap) {
            *cap = (*cap ? *cap * 2 : 1024) + rlen;
            *dst = (char *)realloc(*dst, *cap);
        }
        memcpy(*dst + *len, rep, rlen);
        *len += rlen;
        (*dst)[*len] = '\0';
    }
}

static int mc_extract_lua_line(const char *msg) {
    if (!msg) return 1;
    const char *p = strstr(msg, "]:");
    if (p) {
        int ln = atoi(p + 2);
        if (ln > 0) return ln;
    }
    const char *c = strchr(msg, ':');
    if (c) {
        int ln = atoi(c + 1);
        if (ln > 0) return ln;
    }
    return 1;
}

static char *mc_lua_exec_impl(const char *code, const char *stdin_text, const char *filename, int compile_only, int timeout_ms) {
    McLuaCtx ctx;
    memset(&ctx, 0, sizeof(ctx));
    ctx.mem_limit = MC_MAX_MEM;
    ctx.deadline_ms = mc_now_ms() + (timeout_ms > 0 ? timeout_ms : 15000);
    ctx.stdin_buf = stdin_text ? stdin_text : "";
    ctx.stdin_len = strlen(ctx.stdin_buf);
    ctx.out_buf = (char *)calloc(1, 256);
    ctx.out_cap = 256;

    lua_State *L = lua_newstate(mc_lua_alloc, &ctx);
    const char *err_msg = "";
    int exit_code = 0;
    int err_line = 0;
    int is_compile_err = 0;

    if (!L) {
        err_msg = "Failed to initialize Lua 5.4 VM";
        exit_code = 1;
    } else {
        luaL_openlibs(L);

        /* Sandbox dangerous shell/process functions */
        lua_getglobal(L, "os");
        if (lua_istable(L, -1)) {
            lua_pushcfunction(L, mc_lua_blocked); lua_setfield(L, -2, "execute");
            lua_pushcfunction(L, mc_lua_blocked); lua_setfield(L, -2, "exit");
        }
        lua_pop(L, 1);

        lua_getglobal(L, "io");
        if (lua_istable(L, -1)) {
            lua_pushcfunction(L, mc_lua_blocked); lua_setfield(L, -2, "popen");
            lua_pushcfunction(L, mc_lua_io_write); lua_setfield(L, -2, "write");
            lua_pushcfunction(L, mc_lua_io_read); lua_setfield(L, -2, "read");
        }
        lua_pop(L, 1);

        lua_pushcfunction(L, mc_lua_print);
        lua_setglobal(L, "print");

        lua_sethook(L, mc_timeout_hook, LUA_MASKCOUNT, 20000);

        const char *chunk_name = (filename && filename[0]) ? filename : "main.lua";
        int load_rc = luaL_loadbufferx(L, code ? code : "", strlen(code ? code : ""), chunk_name, "t");
        if (load_rc != LUA_OK) {
            err_msg = lua_tostring(L, -1);
            if (!err_msg) err_msg = "Lua syntax error";
            err_line = mc_extract_lua_line(err_msg);
            exit_code = 1;
            is_compile_err = 1;
        } else if (!compile_only) {
            int run_rc = lua_pcall(L, 0, 0, 0);
            if (run_rc != LUA_OK) {
                err_msg = lua_tostring(L, -1);
                if (!err_msg) err_msg = "Lua runtime error";
                err_line = mc_extract_lua_line(err_msg);
                exit_code = 1;
            }
        }
    }

    if (ctx.truncated) mc_append(&ctx, "\n... (output truncated at 1 MB)\n", 33);

    char *esc_out = (char *)calloc(1, 256); size_t ol = 0, oc = 256;
    char *esc_err = (char *)calloc(1, 256); size_t el = 0, ec = 256;
    mc_json_escape(ctx.out_buf, &esc_out, &ol, &oc);
    mc_json_escape(err_msg, &esc_err, &el, &ec);

    const char *err_type = exit_code == 0 ? "none"
        : ctx.timed_out ? "timeout"
        : is_compile_err ? "compile_error"
        : "runtime_error";

    size_t total = ol + el + 256;
    char *json = (char *)malloc(total);
    snprintf(json, total,
        "{\"ok\":%s,\"exitCode\":%d,\"errorType\":\"%s\",\"line\":%d,\"stdout\":\"%s\",\"stderr\":\"%s\",\"version\":\"%s\"}",
        exit_code == 0 ? "true" : "false",
        exit_code, err_type, err_line,
        esc_out ? esc_out : "",
        esc_err ? esc_err : "",
        LUA_RELEASE
    );

    if (L) lua_close(L);
    free(ctx.out_buf);
    free(esc_out);
    free(esc_err);
    return json;
}

#ifdef __ANDROID__
JNIEXPORT jstring JNICALL
Java_com_mastercoding_offlineide_nativebridges_LuaBridge_nativeExec(
    JNIEnv *env, jclass clazz, jstring jcode, jstring jstdin, jstring jfile, jboolean jcompileOnly, jint jtimeoutMs
) {
    (void)clazz;
    const char *code = jcode ? (*env)->GetStringUTFChars(env, jcode, NULL) : "";
    const char *stdin_s = jstdin ? (*env)->GetStringUTFChars(env, jstdin, NULL) : "";
    const char *fname = jfile ? (*env)->GetStringUTFChars(env, jfile, NULL) : "main.lua";
    char *res = mc_lua_exec_impl(code, stdin_s, fname, jcompileOnly ? 1 : 0, (int)jtimeoutMs);
    if (jcode) (*env)->ReleaseStringUTFChars(env, jcode, code);
    if (jstdin) (*env)->ReleaseStringUTFChars(env, jstdin, stdin_s);
    if (jfile) (*env)->ReleaseStringUTFChars(env, jfile, fname);
    jstring out = (*env)->NewStringUTF(env, res ? res : "{\"ok\":false,\"exitCode\":1,\"stderr\":\"OOM\"}");
    free(res);
    return out;
}
#else
int main(void) {
    char *r1 = mc_lua_exec_impl("local s=0 for i=1,10 do s=s+i end print('LUA54_OK', s)", "", "test.lua", 0, 5000);
    printf("TEST1: %s\n", r1); free(r1);
    char *r2 = mc_lua_exec_impl("local a = 1\nlocal b = == 2\n", "", "bad.lua", 1, 5000);
    printf("TEST2: %s\n", r2); free(r2);
    char *r3 = mc_lua_exec_impl("while true do end", "", "loop.lua", 0, 200);
    printf("TEST3: %s\n", r3); free(r3);
    char *r4 = mc_lua_exec_impl("local x = io.read()\nprint('ECHO:'..x)", "Namaste\n", "in.lua", 0, 5000);
    printf("TEST4: %s\n", r4); free(r4);
    return 0;
}
#endif
