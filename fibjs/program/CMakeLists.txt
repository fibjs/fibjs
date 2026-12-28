cmake_minimum_required(VERSION 3.10)

set(name "fibjs")
project(${name})

include(../../vender/v8/cmake/options.cmake)
include(${CMAKE_CURRENT_LIST_DIR}/../../vender/build_tools/cmake/option.cmake)

include_directories("${PROJECT_SOURCE_DIR}/../../vender/uv/include")

# The vendored libraries are reached through fibjs_vender (defined in
# ../CMakeLists.txt): real targets in the in-tree build, IMPORTED targets in the
# dist build (-DBT_VENDER=dist).  The dist handling itself is part of
# build_tools (vender/build_tools/cmake/vender_dist.cmake).
#
# Only these two final links need the archives, so fibjs_core stays free of the
# build-order dependency on them and its object files can be compiled while the
# vendored libraries are still building.

if(${CMAKE_HOST_SYSTEM_NAME} STREQUAL "Windows")
	if(NOT MSVC)
		# add quote to all paths in CMAKE_RC_COMPILE_OBJECT to make it robustic on Windows.
		#
		# BTW, sh.exe cannot deal with args of `llvm-rc.exe` correctly
		# @see https://stackoverflow.com/questions/34647591/passing-windows-slash-based-parameters-to-a-program-from-bash-script
		set(CMAKE_RC_COMPILE_OBJECT "<CMAKE_RC_COMPILER> //l 0x409 \"<SOURCE>\" //nologo //fo <OBJECT>")
		set(CMAKE_RC_COMPILER llvm-rc)
	endif()

	add_executable(${name} src/app.cpp res/app.rc)
else()
	add_executable(${name} src/app.cpp)
endif()

add_library(js SHARED src/so.cpp)

include_directories(
	"${PROJECT_SOURCE_DIR}/include"
	"${PROJECT_SOURCE_DIR}/../include"
	"${PROJECT_SOURCE_DIR}/../../vender"
	"${PROJECT_SOURCE_DIR}/../../vender/v8"
	"${PROJECT_SOURCE_DIR}/../../vender/v8/include"
	"${PROJECT_SOURCE_DIR}/../../vender/zlib/include"
	"${CMAKE_CURRENT_BINARY_DIR}"
)

target_link_libraries(${name} fibjs_core fibjs_vender)
target_link_libraries(js fibjs_core fibjs_vender)

if(NOT ${CMAKE_HOST_SYSTEM_NAME} STREQUAL "Windows")
	set(link_flags "${link_flags} -rdynamic")
endif()

setup_result_library(${name})
setup_result_library(js)

if("${CMAKE_HOST_SYSTEM_NAME}" STREQUAL "Windows" AND "${BUILD_ARCH}" STREQUAL "ia32")
	# A 32-bit Windows process only gets 2 GiB of user address space unless the
	# image is marked LARGE_ADDRESS_AWARE.  The full test suite has grown the
	# heap to ~1.7 GiB by the time the v8 suite takes a heap snapshot, and the
	# snapshot's own allocations then fail inside V8 with
	# "Out of memory: HashMap::Initialize"; the 32-bit Linux build gets 3 GiB
	# and passes.  Marking the executable gives a WOW64 process the full 4 GiB
	# on 64-bit Windows, while 32-bit Windows simply ignores the flag.
	set_property(TARGET ${name} APPEND_STRING PROPERTY LINK_FLAGS " /LARGEADDRESSAWARE")
endif()

if("${CMAKE_SYSTEM_NAME}" STREQUAL "Linux" AND "${BUILD_ARCH}" STREQUAL "loong64")
	# The loong64 CLFS toolchain defaults to PIE.  qemu-loongarch64 loads
	# ET_DYN executables at 0xaaaaaaaac000 (its 2/3 of the 48-bit guest
	# address space), which is above the 47-bit user VA the emulated CPU
	# reports (CPUCFG1.VABITS = 47).  On x86_64 hosts with 5-level paging
	# the kernel honors that hint and the guest later dies with SIGSEGV;
	# on 4-level hosts the hint is ignored and the binary lands below 47
	# bits.  Link loong64 as ET_EXEC like loong64ow so its load address no
	# longer depends on the host address space.  Only the executable gets
	# -no-pie; libjs.so and the .node addons stay shared objects.
	set_property(TARGET ${name} APPEND_STRING PROPERTY LINK_FLAGS " -no-pie")
endif()