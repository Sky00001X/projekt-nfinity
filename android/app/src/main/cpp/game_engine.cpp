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
    bool flashlightOn = true;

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
    GLuint vbo = 0;
    GLint locTime = -1;
    GLint locYaw = -1;
    GLint locPitch = -1;
    GLint locLowQuality = -1;
    GLint locFlashlight = -1;
    GLint locWalk = -1;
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

// Adaptive mediump atmospheric horror skyline shader (ZTE Blade A73 ultra-smooth!)
static const char* kFragSrc = R"(#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 fragColor;
uniform float uTime;
uniform float uYaw;
uniform float uPitch;
uniform float uLowQuality;
uniform float uFlashlight;
uniform float uWalk;

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
    );
}

void main() {
    float bob = sin(uWalk * 2.2) * 0.008;
    float horizon = 0.48 + uPitch * 0.28 + bob;
    vec2 uv = vUv;

    // Dusk overcast sky with drifting warm amber clouds
    float tSky = clamp((uv.y - horizon) * 2.1, 0.0, 1.0);
    vec3 skyTop = vec3(0.18, 0.21, 0.22);
    vec3 skyMid = vec3(0.46, 0.37, 0.28);
    vec3 skyGlow = vec3(0.76, 0.56, 0.34);
    vec3 sky = mix(skyGlow, mix(skyMid, skyTop, tSky), clamp(tSky * 1.15, 0.0, 1.0));

    vec2 cuv = vec2(uv.x * 3.4 + uYaw * 0.45 + uTime * 0.018, uv.y * 2.8);
    float c = noise(cuv) * 0.65 + noise(cuv * 2.15) * 0.35;
    if (uLowQuality < 0.5) {
        c = c * 0.78 + noise(cuv * 4.4 + uTime * 0.025) * 0.22;
    }
    sky = mix(sky, vec3(0.82, 0.68, 0.48), smoothstep(0.44, 0.86, c) * 0.42 * tSky);

    // Distant ruined city skyline silhouettes wrapped across yaw
    float sx = uv.x * 9.0 + uYaw * 1.65;
    float colId = floor(sx);
    float localX = fract(sx);
    float bHeight = 0.08 + hash(vec2(colId, 3.7)) * 0.24;
    float hasGap = step(0.18, hash(vec2(colId, 9.1)));
    float bEdge = smoothstep(0.08, 0.12, localX) * smoothstep(0.92, 0.88, localX);
    float bMask = hasGap * bEdge * step(uv.y, horizon + bHeight) * step(horizon, uv.y);

    // Tiny blinking red rooftop beacon
    float beaconPos = hash(vec2(colId, 5.2));
    float isBeacon = step(0.82, beaconPos) * bMask;
    float bLight = isBeacon * step(horizon + bHeight - 0.012, uv.y) * (0.5 + 0.5 * sin(uTime * 3.2 + colId));

    // Flooded road & overgrown mossy sidewalks
    float roadX = abs(uv.x - 0.5 + sin(uYaw * 0.4) * 0.04);
    float depth = clamp((horizon - uv.y) * 2.2, 0.0, 1.0);
    float ripple = sin(uv.x * 28.0 + uTime * 2.4 + uWalk) * cos(uv.y * 34.0 - uTime * 1.8) * 0.025 * depth;
    vec3 water = mix(vec3(0.16, 0.19, 0.17), vec3(0.32, 0.27, 0.21), smoothstep(0.3, 0.0, depth)) + ripple;
    vec3 mossSide = vec3(0.11, 0.15, 0.10) * (0.75 + 0.4 * noise(uv * 16.0));
    vec3 floorCol = mix(water, mossSide, smoothstep(0.16 + depth * 0.14, 0.28 + depth * 0.2, roadX));

    float isSky = smoothstep(horizon - 0.012, horizon + 0.012, uv.y);
    vec3 col = mix(floorCol, sky, isSky);
    vec3 buildingCol = vec3(0.09, 0.10, 0.10) + vec3(0.04, 0.05, 0.03) * noise(vec2(sx * 3.0, uv.y * 18.0));
    col = mix(col, buildingCol, bMask * 0.92);
    col += vec3(0.95, 0.18, 0.12) * bLight * 0.85;

    // Horizon fog mist
    float fog = exp(-abs(uv.y - horizon) * 9.5);
    col = mix(col, skyGlow * 0.65, fog * 0.55);

    // Interactive warm flashlight cone in center of screen
    float fDist = length((uv - vec2(0.5, 0.46)) * vec2(1.45, 1.0));
    float beam = exp(-fDist * fDist * 8.5) * uFlashlight * (1.0 - isSky * 0.72);
    col += vec3(1.0, 0.84, 0.58) * beam * 0.48;

    // Floating atmospheric dust spores
    float sp = smoothstep(0.992, 0.999, noise(uv * 22.0 + vec2(uTime * 0.08, -uTime * 0.12)));
    col += vec3(0.92, 0.82, 0.55) * sp * 0.45;

    // Subtle cinematic horror vignette
    float vig = 1.0 - smoothstep(0.45, 0.96, length(uv - vec2(0.5, 0.5)));
    col *= (0.55 + 0.45 * vig);

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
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
    std::lock_guard<std::mutex> lock(gState.mutex);
    glClearColor(0.06f, 0.07f, 0.06f, 1.0f);
    GLuint vs = compileShader(GL_VERTEX_SHADER, kVertSrc);
    GLuint fs = compileShader(GL_FRAGMENT_SHADER, kFragSrc);
    gState.program = glCreateProgram();
    glAttachShader(gState.program, vs);
    glAttachShader(gState.program, fs);
    glLinkProgram(gState.program);
    glDeleteShader(vs);
    glDeleteShader(fs);

    gState.locTime = glGetUniformLocation(gState.program, "uTime");
    gState.locYaw = glGetUniformLocation(gState.program, "uYaw");
    gState.locPitch = glGetUniformLocation(gState.program, "uPitch");
    gState.locLowQuality = glGetUniformLocation(gState.program, "uLowQuality");
    gState.locFlashlight = glGetUniformLocation(gState.program, "uFlashlight");
    gState.locWalk = glGetUniformLocation(gState.program, "uWalk");

    const float quad[] = {-1.f, -1.f, 1.f, -1.f, -1.f, 1.f, 1.f, 1.f};
    glGenVertexArrays(1, &gState.vao);
    glBindVertexArray(gState.vao);
    glGenBuffers(1, &gState.vbo);
    glBindBuffer(GL_ARRAY_BUFFER, gState.vbo);
    glBufferData(GL_ARRAY_BUFFER, sizeof(quad), quad, GL_STATIC_DRAW);
    glEnableVertexAttribArray(0);
    glVertexAttribPointer(0, 2, GL_FLOAT, GL_FALSE, 2 * sizeof(float), nullptr);
    gState.lastTime = std::chrono::steady_clock::now();
}

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_onSurfaceChanged(JNIEnv*, jobject, jint w, jint h) {
    if (w <= 0 || h <= 0) return;
    gState.viewportW = w;
    gState.viewportH = h;
    glViewport(0, 0, w, h);
}

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_onDrawFrame(JNIEnv*, jobject) {
    auto now = std::chrono::steady_clock::now();
    float dt = std::chrono::duration<float>(now - gState.lastTime).count();
    gState.lastTime = now;
    if (dt < 0.0f || dt > 0.05f) dt = 0.016f;

    std::lock_guard<std::mutex> lock(gState.mutex);
    if (gState.program == 0 || gState.vao == 0) {
        glClear(GL_COLOR_BUFFER_BIT);
        return;
    }

    gState.elapsedSeconds += dt;
    gState.yaw -= gState.lookDeltaX * 0.004f;
    gState.pitch = std::max(-0.85f, std::min(0.85f, gState.pitch - gState.lookDeltaY * 0.003f));
    gState.lookDeltaX = 0.0f;
    gState.lookDeltaY = 0.0f;

    float speed = 3.9f;
    gState.playerX += (-std::sin(gState.yaw) * gState.touchMoveY + std::cos(gState.yaw) * gState.touchMoveX) * speed * dt;
    gState.playerZ += (-std::cos(gState.yaw) * gState.touchMoveY - std::sin(gState.yaw) * gState.touchMoveX) * speed * dt;
    float walk = std::hypot(gState.playerX, gState.playerZ - 32.0f);

    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
    glUseProgram(gState.program);
    if (gState.locTime >= 0) glUniform1f(gState.locTime, (float)gState.elapsedSeconds);
    if (gState.locYaw >= 0) glUniform1f(gState.locYaw, gState.yaw);
    if (gState.locPitch >= 0) glUniform1f(gState.locPitch, gState.pitch);
    if (gState.locLowQuality >= 0) glUniform1f(gState.locLowQuality, gState.isZteBladeA73 ? 1.0f : 0.0f);
    if (gState.locFlashlight >= 0) glUniform1f(gState.locFlashlight, gState.flashlightOn ? 1.0f : 0.0f);
    if (gState.locWalk >= 0) glUniform1f(gState.locWalk, walk);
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

JNIEXPORT void JNICALL
Java_com_diestille_game_NativeBridge_setFlashlight(JNIEnv*, jobject, jboolean on) {
    std::lock_guard<std::mutex> lock(gState.mutex);
    gState.flashlightOn = on;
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
