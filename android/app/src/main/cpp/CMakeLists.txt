cmake_minimum_required(VERSION 3.22.1)
project(diestille_engine LANGUAGES CXX)

add_library(diestille_engine SHARED
    game_engine.cpp
)

target_compile_features(diestille_engine PRIVATE cxx_std_17)

find_library(log-lib log)
find_library(android-lib android)
find_library(gles3-lib GLESv3)

target_link_libraries(diestille_engine
    ${gles3-lib}
    ${log-lib}
    ${android-lib}
)
