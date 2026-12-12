// Windows'ta release sürümünde arkada konsol penceresi açılmasın.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    okantv_lib::run()
}
