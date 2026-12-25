// Rust — Compiled & Run Offline
fn main() {
    println!("Hello from Rust (Offline rustc)!");
    let sum: i32 = (1..=10).sum();
    let sq: Vec<i32> = (1..=6).map(|n| n * n).collect();
    println!("Sum 1..=10 = {} | Squares = {:?}", sum, sq);
}
