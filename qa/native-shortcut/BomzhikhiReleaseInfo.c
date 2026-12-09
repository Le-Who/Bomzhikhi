#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#include <windows.h>

// Standalone information window. No configuration, files, network, child processes or elevation.
int WINAPI wWinMain(HINSTANCE instance, HINSTANCE previous, PWSTR arguments, int show)
{
    (void)instance;
    (void)previous;
    (void)show;
    if (arguments && *arguments) return 64;

    int answer = MessageBoxW(NULL,
        L"Справка о выпуске 1.12.0.\n\n"
        L"Это отдельное демонстрационное окно. Оно не запускает Discord, "
        L"не загружает плагин и не меняет настройки.",
        L"Бомжихи 1.12.0", MB_OK | MB_ICONINFORMATION);
    return answer == IDOK ? 0 : 1;
}
