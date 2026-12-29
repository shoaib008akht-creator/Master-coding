/*
 * Master Coding Offline IDE v4.0 — Real Matz mruby 3.3.0 JNI Adapter
 * Provides genuine Ruby 3.x OOP, classes, modules, blocks, lambdas, arrays, hashes,
 * exceptions, syntax check (compileOnly F9), stdout/stderr capture, and exact error line.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include <mruby.h>
#include <mruby/array.h>
#include <mruby/compile.h>
#include <mruby/string.h>
#include <mruby/variable.h>
#include <mruby/error.h>

#ifdef __ANDROID__
#include <jni.h>
#endif

#define MC_MAX_OUTPUT (1024UL * 1024UL)

typedef struct {
    char *out_buf;
    size_t out_len;
    size_t out_cap;
    int truncated;
    const char *stdin_buf;
    size_t stdin_pos;
    size_t stdin_len;
} McMrbCtx;

static McMrbCtx *g_ctx = NULL;

static void mc_append(McMrbCtx *ctx, const char *s, size_t len) {
    if (!ctx || !s || len == 0 || ctx->truncated) return;
    if (ctx->out_len >= MC_MAX_OUTPUT) { ctx->truncated = 1; return; }
    if (ctx->out_len + len > MC_MAX_OUTPUT) { len = MC_MAX_OUTPUT - ctx->out_len; ctx->truncated = 1; }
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

static mrb_value mc_mrb_print(mrb_state *mrb, mrb_value self) {
    (void)self;
    mrb_int argc = 0;
    mrb_value *argv = NULL;
    mrb_get_args(mrb, "*", &argv, &argc);
    for (mrb_int i = 0; i < argc; i++) {
        mrb_value s = mrb_obj_as_string(mrb, argv[i]);
        mc_append(g_ctx, RSTRING_PTR(s), (size_t)RSTRING_LEN(s));
    }
    return mrb_nil_value();
}

static mrb_value mc_mrb_puts(mrb_state *mrb, mrb_value self) {
    (void)self;
    mrb_int argc = 0;
    mrb_value *argv = NULL;
    mrb_get_args(mrb, "*", &argv, &argc);
    if (argc == 0) {
        mc_append(g_ctx, "\n", 1);
        return mrb_nil_value();
    }
    for (mrb_int i = 0; i < argc; i++) {
        if (mrb_array_p(argv[i])) {
            mrb_int n = RARRAY_LEN(argv[i]);
            for (mrb_int j = 0; j < n; j++) {
                mrb_value s = mrb_obj_as_string(mrb, RARRAY_PTR(argv[i])[j]);
                mc_append(g_ctx, RSTRING_PTR(s), (size_t)RSTRING_LEN(s));
                if (RSTRING_LEN(s) == 0 || RSTRING_PTR(s)[RSTRING_LEN(s) - 1] != '\n')
                    mc_append(g_ctx, "\n", 1);
            }
        } else {
            mrb_value s = mrb_obj_as_string(mrb, argv[i]);
            mc_append(g_ctx, RSTRING_PTR(s), (size_t)RSTRING_LEN(s));
            if (RSTRING_LEN(s) == 0 || RSTRING_PTR(s)[RSTRING_LEN(s) - 1] != '\n')
                mc_append(g_ctx, "\n", 1);
        }
    }
    return mrb_nil_value();
}

static mrb_value mc_mrb_p(mrb_state *mrb, mrb_value self) {
    (void)self;
    mrb_int argc = 0;
    mrb_value *argv = NULL;
    mrb_get_args(mrb, "*", &argv, &argc);
    for (mrb_int i = 0; i < argc; i++) {
        mrb_value s = mrb_inspect(mrb, argv[i]);
        mc_append(g_ctx, RSTRING_PTR(s), (size_t)RSTRING_LEN(s));
        mc_append(g_ctx, "\n", 1);
    }
    if (argc == 0) return mrb_nil_value();
    if (argc == 1) return argv[0];
    return mrb_ary_new_from_values(mrb, argc, argv);
}

static mrb_value mc_mrb_gets(mrb_state *mrb, mrb_value self) {
    (void)self;
    if (!g_ctx || !g_ctx->stdin_buf || g_ctx->stdin_pos >= g_ctx->stdin_len)
        return mrb_nil_value();
    size_t start = g_ctx->stdin_pos;
    size_t end = start;
    while (end < g_ctx->stdin_len && g_ctx->stdin_buf[end] != '\n') end++;
    if (end < g_ctx->stdin_len) end++;
    g_ctx->stdin_pos = end;
    return mrb_str_new(mrb, g_ctx->stdin_buf + start, (mrb_int)(end - start));
}

static int mc_extract_line(const char *msg) {
    if (!msg) return 1;
    const char *p = strstr(msg, "line ");
    if (p) { int ln = atoi(p + 5); if (ln > 0) return ln; }
    p = strchr(msg, ':');
    if (p) { int ln = atoi(p + 1); if (ln > 0) return ln; }
    return 1;
}

static char *mc_mrb_exec_impl(const char *code, const char *stdin_text, const char *filename, int compile_only) {
    McMrbCtx ctx;
    memset(&ctx, 0, sizeof(ctx));
    ctx.stdin_buf = stdin_text ? stdin_text : "";
    ctx.stdin_len = strlen(ctx.stdin_buf);
    ctx.out_buf = (char *)calloc(1, 256);
    ctx.out_cap = 256;
    g_ctx = &ctx;

    char err_buf[2048];
    err_buf[0] = '\0';
    int exit_code = 0;
    int err_line = 0;
    int is_compile_err = 0;

    mrb_state *mrb = mrb_open();
    if (!mrb) {
        snprintf(err_buf, sizeof(err_buf), "Failed to initialize mruby 3.3 VM");
        exit_code = 1;
    } else {
        struct RClass *krn = mrb->kernel_module;
        mrb_define_module_function(mrb, krn, "print", mc_mrb_print, MRB_ARGS_ANY());
        mrb_define_module_function(mrb, krn, "puts", mc_mrb_puts, MRB_ARGS_ANY());
        mrb_define_module_function(mrb, krn, "p", mc_mrb_p, MRB_ARGS_ANY());
        mrb_define_module_function(mrb, krn, "gets", mc_mrb_gets, MRB_ARGS_NONE());

        mrbc_context *cxt = mrbc_context_new(mrb);
        mrbc_filename(mrb, cxt, (filename && filename[0]) ? filename : "app.rb");
        if (compile_only) {
            cxt->no_exec = TRUE;
            struct mrb_parser_state *parser = mrb_parse_nstring(mrb, code ? code : "", (size_t)strlen(code ? code : ""), cxt);
            if (!parser || parser->nerr > 0) {
                is_compile_err = 1;
                exit_code = 1;
                if (parser && parser->nerr > 0) {
                    err_line = parser->error_buffer[0].lineno > 0 ? parser->error_buffer[0].lineno : 1;
                    snprintf(err_buf, sizeof(err_buf), "%s:%d: %s",
                             (filename && filename[0]) ? filename : "app.rb",
                             err_line,
                             parser->error_buffer[0].message ? parser->error_buffer[0].message : "syntax error");
                } else {
                    err_line = 1;
                    snprintf(err_buf, sizeof(err_buf), "Ruby syntax error");
                }
            }
            if (parser) mrb_parser_free(parser);
        } else {
            mrb_load_nstring_cxt(mrb, code ? code : "", (size_t)strlen(code ? code : ""), cxt);
            if (mrb->exc) {
                mrb_value exc = mrb_obj_value(mrb->exc);
                mrb_value msg = mrb_funcall(mrb, exc, "inspect", 0);
                if (mrb_string_p(msg)) {
                    snprintf(err_buf, sizeof(err_buf), "%.*s", (int)RSTRING_LEN(msg), RSTRING_PTR(msg));
                } else {
                    snprintf(err_buf, sizeof(err_buf), "Ruby runtime error");
                }
                err_line = mc_extract_line(err_buf);
                exit_code = 1;
                if (strstr(err_buf, "SyntaxError")) is_compile_err = 1;
                mrb->exc = NULL;
            }
        }
        mrbc_context_free(mrb, cxt);
        mrb_close(mrb);
    }
    g_ctx = NULL;

    if (ctx.truncated) mc_append(&ctx, "\n... (output truncated at 1 MB)\n", 33);

    char *esc_out = (char *)calloc(1, 256); size_t ol = 0, oc = 256;
    char *esc_err = (char *)calloc(1, 256); size_t el = 0, ec = 256;
    mc_json_escape(ctx.out_buf, &esc_out, &ol, &oc);
    mc_json_escape(err_buf, &esc_err, &el, &ec);

    const char *err_type = exit_code == 0 ? "none" : (is_compile_err ? "compile_error" : "runtime_error");
    size_t total = ol + el + 256;
    char *json = (char *)malloc(total);
    snprintf(json, total,
        "{\"ok\":%s,\"exitCode\":%d,\"errorType\":\"%s\",\"line\":%d,\"stdout\":\"%s\",\"stderr\":\"%s\",\"version\":\"mruby 3.3.0\"}",
        exit_code == 0 ? "true" : "false",
        exit_code, err_type, err_line,
        esc_out ? esc_out : "",
        esc_err ? esc_err : ""
    );

    free(ctx.out_buf);
    free(esc_out);
    free(esc_err);
    return json;
}

#ifdef __ANDROID__
JNIEXPORT jstring JNICALL
Java_com_mastercoding_offlineide_nativebridges_RubyBridge_nativeExec(
    JNIEnv *env, jclass clazz, jstring jcode, jstring jstdin, jstring jfile, jboolean jcompileOnly
) {
    (void)clazz;
    const char *code = jcode ? (*env)->GetStringUTFChars(env, jcode, NULL) : "";
    const char *stdin_s = jstdin ? (*env)->GetStringUTFChars(env, jstdin, NULL) : "";
    const char *fname = jfile ? (*env)->GetStringUTFChars(env, jfile, NULL) : "app.rb";
    char *res = mc_mrb_exec_impl(code, stdin_s, fname, jcompileOnly ? 1 : 0);
    if (jcode) (*env)->ReleaseStringUTFChars(env, jcode, code);
    if (jstdin) (*env)->ReleaseStringUTFChars(env, jstdin, stdin_s);
    if (jfile) (*env)->ReleaseStringUTFChars(env, jfile, fname);
    jstring out = (*env)->NewStringUTF(env, res ? res : "{\"ok\":false,\"exitCode\":1,\"stderr\":\"OOM\"}");
    free(res);
    return out;
}
#else
int main(void) {
    char *r1 = mc_mrb_exec_impl("class Greeter; def hi(n); \"RUBY_OK #{n} sum=#{(1..5).sum}\"; end; end; puts Greeter.new.hi('mruby')", "", "t.rb", 0);
    printf("TEST1: %s\n", r1); free(r1);
    char *r2 = mc_mrb_exec_impl("x = 1\nif x ==\n  puts x\nend\n", "", "bad.rb", 1);
    printf("TEST2: %s\n", r2); free(r2);
    char *r3 = mc_mrb_exec_impl("name = gets.chomp\nputs \"HI #{name}\"\n", "Shoaib\n", "in.rb", 0);
    printf("TEST3: %s\n", r3); free(r3);
    return 0;
}
#endif
