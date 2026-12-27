#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <jni.h>
#include <pty.h>
#include <signal.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <termios.h>
#include <unistd.h>
#include <android/log.h>

#define LOG_TAG "SpacePty"
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

static void free_string_array(char **arr, jsize count) {
    if (!arr) return;
    for (jsize i = 0; i < count; i++) {
        free(arr[i]);
    }
    free(arr);
}

static char **jarray_to_carray(JNIEnv *env, jobjectArray jarr, jsize *out_len) {
    if (!jarr) {
        *out_len = 0;
        char **empty = (char **)calloc(1, sizeof(char *));
        return empty;
    }
    jsize len = (*env)->GetArrayLength(env, jarr);
    char **carr = (char **)calloc((size_t)len + 1, sizeof(char *));
    if (!carr) return NULL;
    for (jsize i = 0; i < len; i++) {
        jstring jstr = (jstring)(*env)->GetObjectArrayElement(env, jarr, i);
        if (!jstr) continue;
        const char *utf = (*env)->GetStringUTFChars(env, jstr, NULL);
        if (utf) {
            carr[i] = strdup(utf);
            (*env)->ReleaseStringUTFChars(env, jstr, utf);
        }
        (*env)->DeleteLocalRef(env, jstr);
    }
    *out_len = len;
    return carr;
}

JNIEXPORT jintArray JNICALL
Java_dev_spaceos_computer_native_SpacePty_nativeSpawn(
    JNIEnv *env,
    jobject thiz,
    jstring jExecPath,
    jobjectArray jArgs,
    jobjectArray jEnv,
    jstring jCwd,
    jint rows,
    jint cols
) {
    (void)thiz;
    const char *execPath = (*env)->GetStringUTFChars(env, jExecPath, NULL);
    const char *cwd = jCwd ? (*env)->GetStringUTFChars(env, jCwd, NULL) : NULL;

    jsize argc = 0;
    jsize envc = 0;
    char **argv = jarray_to_carray(env, jArgs, &argc);
    char **envp = jarray_to_carray(env, jEnv, &envc);

    if (!execPath || !argv || !envp) {
        if (execPath) (*env)->ReleaseStringUTFChars(env, jExecPath, execPath);
        if (cwd) (*env)->ReleaseStringUTFChars(env, jCwd, cwd);
        free_string_array(argv, argc);
        free_string_array(envp, envc);
        return NULL;
    }

    struct winsize ws;
    memset(&ws, 0, sizeof(ws));
    ws.ws_row = (unsigned short)(rows > 0 ? rows : 24);
    ws.ws_col = (unsigned short)(cols > 0 ? cols : 80);

    int master_fd = -1;
    pid_t pid = forkpty(&master_fd, NULL, NULL, &ws);
    if (pid < 0) {
        LOGE("forkpty failed: %s", strerror(errno));
        (*env)->ReleaseStringUTFChars(env, jExecPath, execPath);
        if (cwd) (*env)->ReleaseStringUTFChars(env, jCwd, cwd);
        free_string_array(argv, argc);
        free_string_array(envp, envc);
        return NULL;
    }

    if (pid == 0) {
        /* Child process: reset signal mask, close inherited high fds, chdir, execve. */
        sigset_t empty;
        sigemptyset(&empty);
        sigprocmask(SIG_SETMASK, &empty, NULL);

        long max_fd = sysconf(_SC_OPEN_MAX);
        if (max_fd < 0 || max_fd > 4096) max_fd = 1024;
        for (int fd = 3; fd < max_fd; fd++) {
            close(fd);
        }

        if (cwd && cwd[0] != '\0') {
            if (chdir(cwd) != 0) {
                (void)chdir("/");
            }
        }

        execve(execPath, argv, envp);
        const char *msg = "SpacePty execve failed\r\n";
        ssize_t ignored = write(STDERR_FILENO, msg, strlen(msg));
        (void)ignored;
        _exit(127);
    }

    /* Parent: set O_CLOEXEC on master_fd */
    int flags = fcntl(master_fd, F_GETFD);
    if (flags >= 0) {
        fcntl(master_fd, F_SETFD, flags | FD_CLOEXEC);
    }

    (*env)->ReleaseStringUTFChars(env, jExecPath, execPath);
    if (cwd) (*env)->ReleaseStringUTFChars(env, jCwd, cwd);
    free_string_array(argv, argc);
    free_string_array(envp, envc);

    jint result[2] = { (jint)pid, (jint)master_fd };
    jintArray jResult = (*env)->NewIntArray(env, 2);
    if (!jResult) {
        close(master_fd);
        kill(pid, SIGKILL);
        waitpid(pid, NULL, 0);
        return NULL;
    }
    (*env)->SetIntArrayRegion(env, jResult, 0, 2, result);
    return jResult;
}

JNIEXPORT jint JNICALL
Java_dev_spaceos_computer_native_SpacePty_nativeRead(
    JNIEnv *env,
    jobject thiz,
    jint fd,
    jbyteArray jBuffer
) {
    (void)thiz;
    if (fd < 0 || !jBuffer) return -1;
    jsize len = (*env)->GetArrayLength(env, jBuffer);
    if (len <= 0) return 0;

    jbyte *buf = (*env)->GetByteArrayElements(env, jBuffer, NULL);
    if (!buf) return -1;

    ssize_t n;
    do {
        n = read(fd, buf, (size_t)len);
    } while (n < 0 && errno == EINTR);

    int ret;
    if (n < 0) {
        ret = (errno == EIO) ? 0 : -errno;
    } else {
        ret = (int)n;
    }
    (*env)->ReleaseByteArrayElements(env, jBuffer, buf, 0);
    return ret;
}

JNIEXPORT jint JNICALL
Java_dev_spaceos_computer_native_SpacePty_nativeWrite(
    JNIEnv *env,
    jobject thiz,
    jint fd,
    jbyteArray jData,
    jint length
) {
    (void)thiz;
    if (fd < 0 || !jData || length <= 0) return 0;
    jsize arr_len = (*env)->GetArrayLength(env, jData);
    if (length > arr_len) length = arr_len;

    jbyte *buf = (*env)->GetByteArrayElements(env, jData, NULL);
    if (!buf) return -1;

    ssize_t total = 0;
    while (total < length) {
        ssize_t n = write(fd, buf + total, (size_t)(length - total));
        if (n < 0) {
            if (errno == EINTR) continue;
            total = -errno;
            break;
        }
        total += n;
    }
    (*env)->ReleaseByteArrayElements(env, jData, buf, JNI_ABORT);
    return (jint)total;
}

JNIEXPORT jint JNICALL
Java_dev_spaceos_computer_native_SpacePty_nativeResize(
    JNIEnv *env,
    jobject thiz,
    jint fd,
    jint rows,
    jint cols
) {
    (void)env;
    (void)thiz;
    if (fd < 0) return -1;
    struct winsize ws;
    memset(&ws, 0, sizeof(ws));
    ws.ws_row = (unsigned short)(rows > 0 ? rows : 24);
    ws.ws_col = (unsigned short)(cols > 0 ? cols : 80);
    if (ioctl(fd, TIOCSWINSZ, &ws) != 0) {
        return -errno;
    }
    return 0;
}

JNIEXPORT jint JNICALL
Java_dev_spaceos_computer_native_SpacePty_nativeClose(
    JNIEnv *env,
    jobject thiz,
    jint fd,
    jint pid,
    jint signalNum
) {
    (void)env;
    (void)thiz;
    if (fd >= 0) {
        close(fd);
    }
    if (pid > 0) {
        kill(pid, signalNum > 0 ? signalNum : SIGHUP);
        int status = 0;
        pid_t r = waitpid(pid, &status, WNOHANG);
        if (r == 0) {
            usleep(50000);
            r = waitpid(pid, &status, WNOHANG);
            if (r == 0) {
                kill(pid, SIGKILL);
                waitpid(pid, &status, 0);
            }
        }
        return WIFEXITED(status) ? WEXITSTATUS(status) : -1;
    }
    return 0;
}
