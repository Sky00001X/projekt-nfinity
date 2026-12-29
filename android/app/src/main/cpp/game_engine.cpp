#include <jni.h>
#include <GLES3/gl3.h>
#include <android/log.h>
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <mutex>
#include <string>

#define LOG_TAG "DieStilleNative"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)

struct EngineState {
    float renderScale = 0.85f;
    int targetFps = 60;
    bool enableShadows = false;
    int maxParticles = 100;
    bool isZteBladeA73 = false;

    float playerX = 0.0f;
    float playerZ = 32.0f;
    float yaw = 0.0f;
    float pitch = 0.0f;
    float hp = 100.0f;
    int batteries = 0;
    int ammo = 6;
    int reserveAmmo = 12;
    int bandages = 1;
    int chapter = 1;
    double elapsedSeconds = 0.0;

    float touchMoveX = 0.0f;
    float touchMoveY = 0.0f;
    float lookDeltaX = 0.0f;
    float lookDeltaY = 0.0f;

    int viewportW = 1280;
    int viewportH = 720;
    GLuint program = 0;
    GLuint vao = 0;
    std::chrono::steady_clock::time_point lastTime;
    std::mutex mutex;
};

static EngineState gState;

static const char* kVertSrc = R"(#version 300 es
precision mediump float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
}
)";

// Adaptive mediump atmospheric shader optimized for Mali/PowerVR/Unisoc GPUs (ZTE Blade A73!)
static const char* kFragSrc = R"(#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 fragColor;
uniform float uTime;
uniform float uYaw;
uniform float uPitch;
uniform float uLowQuality;

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
    float horizon = 0.52 + uPitch * 0.3;
    vec3 skyTop = vec3(0.32, 0.36, 0.35);
    vec3 skyHorizon = vec3(0.68, 0.56, 0.42);
    vec3 groundMoss = vec3(0.14, 0.18, 0.13);
    vec3 waterCol = vec3(0.11, 0.17, 0.16);

    float t = clamp((vUv.y - horizon) * 2.2, 0.0, 1.0);
    vec3 sky = mix(skyHorizon, skyTop, t);

    // Lightweight drifting clouds (2 octaves on ZTE Blade A73, 3 on 4GB+ devices)
    vec2 cuv = vec2(vUv.x * 3.0 + uYaw * 0.6 + uTime * 0.02, vUv.y * 2.5);
    float c = noise(cuv) * 0.65 + noise(cuv * 2.1) * 0.35;
    if (uLowQuality < 0.5) {
        c = c * 0.78 + noise(cuv * 4.3 + uTime * 0.03) * 0.22;
    }
    sky = mix(sky, vec3(0.84, 0.74, 0.58), smoothstep(0.42, 0.85, c) * 0.45 * t);

    // Ground & flooded plaza reflection
    float ripple = sin(vUv.x * 32.0 + uTime * 2.2) * cos(vUv.y * 24.0 - uTime * 1.7) * 0.03;
    vec3 floorCol = mix(waterCol + ripple * vec3(0.25, 0.28, 0.24), groundMoss, smoothstep(0.18, 0.42, abs(vUv.x - 0.5)));

    float isSky = smoothstep(horizon - 0.015, horizon + 0.015, vUv.y);
    vec3 col = mix(floorCol, sky, isSky);
    // Atmospheric fog band
    col = mix(col, skyHorizon * 0.8, exp(-abs(vUv.y - horizon) * 9.0) * 0.55);
    fragColor = vec4(col, 1.0);
}
)";

static GLuint compileShader(GLenum type, const char* src) {
    GLuint s = glCreateShader(type);
    glShaderSource(s, 1, &src, nullptr);
    glCompileShader(s);
    GLint ok = 0;
    glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
    if (!ok) {
        char buf[512];
        glGetShaderInfoLog(s, sizeof(buf), nullptr, buf);
        LOGI("Shader compile error: %s", buf);
    }
    return s;
}

extern "C" {

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_setQualityProfile(
        JNIEnv*, jobject,
        jfloat renderScale, jint targetFps, jboolean enableShadows,
        jint maxParticles, jboolean isZteBladeA73
) {
    std::lock_guard<std::mutex> lock(gState.mutex);
    gState.renderScale = renderScale;
    gState.targetFps = targetFps;
    gState.enableShadows = enableShadows;
    gState.maxParticles = maxParticles;
    gState.isZteBladeA73 = isZteBladeA73;
    LOGI("Profile active: scale=%.2f fps=%d bladeA73=%d", renderScale, targetFps, (int)isZteBladeA73);
}

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_onSurfaceCreated(JNIEnv*, jobject) {
    glClearColor(0.05f, 0.07f, 0.06f, 1.0f);
    GLuint vs = compileShader(GL_VERTEX_SHADER, kVertSrc);
    GLuint fs = compileShader(GL_FRAGMENT_SHADER, kFragSrc);
    gState.program = glCreateProgram();
    glAttachShader(gState.program, vs);
    glAttachShader(gState.program, fs);
    glLinkProgram(gState.program);
    glDeleteShader(vs);
    glDeleteShader(fs);

    const float quad[] = {-1.f, -1.f, 1.f, -1.f, -1.f, 1.f, 1.f, 1.f};
    glGenVertexArrays(1, &gState.vao);
    glBindVertexArray(gState.vao);
    GLuint vbo = 0;
    glGenBuffers(1, &vbo);
    glBindBuffer(GL_ARRAY_BUFFER, vbo);
    glBufferData(GL_ARRAY_BUFFER, sizeof(quad), quad, GL_STATIC_DRAW);
    glEnableVertexAttribArray(0);
    glVertexAttribPointer(0, 2, GL_FLOAT, GL_FALSE, 2 * sizeof(float), nullptr);
    gState.lastTime = std::chrono::steady_clock::now();
}

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_onSurfaceChanged(JNIEnv*, jobject, jint w, jint h) {
    gState.viewportW = w;
    gState.viewportH = h;
    glViewport(0, 0, w, h);
}

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_onDrawFrame(JNIEnv*, jobject) {
    auto now = std::chrono::steady_clock::now();
    float dt = std::chrono::duration<float>(now - gState.lastTime).count();
    gState.lastTime = now;
    if (dt > 0.05f) dt = 0.05f;

    std::lock_guard<std::mutex> lock(gState.mutex);
    gState.elapsedSeconds += dt;
    gState.yaw -= gState.lookDeltaX * 0.004f;
    gState.pitch = std::max(-0.85f, std::min(0.85f, gState.pitch - gState.lookDeltaY * 0.003f));
    gState.lookDeltaX = 0.0f;
    gState.lookDeltaY = 0.0f;

    float speed = 3.9f;
    gState.playerX += (-std::sin(gState.yaw) * gState.touchMoveY + std::cos(gState.yaw) * gState.touchMoveX) * speed * dt;
    gState.playerZ += (-std::cos(gState.yaw) * gState.touchMoveY - std::sin(gState.yaw) * gState.touchMoveX) * speed * dt;

    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
    glUseProgram(gState.program);
    glUniform1f(glGetUniformLocation(gState.program, "uTime"), (float)gState.elapsedSeconds);
    glUniform1f(glGetUniformLocation(gState.program, "uYaw"), gState.yaw);
    glUniform1f(glGetUniformLocation(gState.program, "uPitch"), gState.pitch);
    glUniform1f(glGetUniformLocation(gState.program, "uLowQuality"), gState.isZteBladeA73 ? 1.0f : 0.0f);
    glBindVertexArray(gState.vao);
    glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
}

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_setTouchMove(JNIEnv*, jobject, jfloat x, jfloat y) {
    std::lock_guard<std::mutex> lock(gState.mutex);
    gState.touchMoveX = x;
    gState.touchMoveY = y;
}

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_addLookDelta(JNIEnv*, jobject, jfloat dx, jfloat dy) {
    std::lock_guard<std::mutex> lock(gState.mutex);
    gState.lookDeltaX += dx;
    gState.lookDeltaY += dy;
}

JNIEXPORT jstring JNICALL
Java_com_diestille_game_NativeBridge_getSaveJson(JNIEnv* env, jobject) {
    std::lock_guard<std::mutex> lock(gState.mutex);
    char buf[512];
    std::snprintf(
            buf, sizeof(buf),
            "{\"x\":%.2f,\"z\":%.2f,\"yaw\":%.3f,\"pitch\":%.3f,\"hp\":%.1f,"
            "\"batteries\":%d,\"ammo\":%d,\"reserveAmmo\":%d,\"bandages\":%d,"
            "\"chapter\":%d,\"elapsed\":%.1f,\"bladeA73\":%s}",
            gState.playerX, gState.playerZ, gState.yaw, gState.pitch, gState.hp,
            gState.batteries, gState.ammo, gState.reserveAmmo, gState.bandages,
            gState.chapter, gState.elapsedSeconds, gState.isZteBladeA73 ? "true" : "false"
    );
    return env->NewStringUTF(buf);
}

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_loadSaveJson(JNIEnv* env, jobject, jstring jsonStr) {
    if (!jsonStr) return;
    const char* raw = env->GetStringUTFChars(jsonStr, nullptr);
    if (!raw) return;
    std::lock_guard<std::mutex> lock(gState.mutex);
    std::sscanf(
            raw,
            "{\"x\":%f,\"z\":%f,\"yaw\":%f,\"pitch\":%f,\"hp\":%f,"
            "\"batteries\":%d,\"ammo\":%d,\"reserveAmmo\":%d,\"bandages\":%d,"
            "\"chapter\":%d,\"elapsed\":%lf",
            &gState.playerX, &gState.playerZ, &gState.yaw, &gState.pitch, &gState.hp,
            &gState.batteries, &gState.ammo, &gState.reserveAmmo, &gState.bandages,
            &gState.chapter, &gState.elapsedSeconds
    );
    env->ReleaseStringUTFChars(jsonStr, raw);
}

} // extern "C"
