cmake_minimum_required(VERSION 3.22.1)
project(spacepty C)

add_library(spacepty SHARED zeropty.c)

target_compile_options(spacepty PRIVATE
    -Wall
    -Wextra
    -Werror
    -O2
)

# Android 15/16 16 KB page-size alignment compliance
target_link_options(spacepty PRIVATE
    -Wl,-z,max-page-size=16384
    -Wl,-z,common-page-size=16384
)

find_library(log-lib log)
target_link_libraries(spacepty ${log-lib})
