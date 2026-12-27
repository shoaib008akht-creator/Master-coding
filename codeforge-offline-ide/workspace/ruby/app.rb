# Ruby — Offline Runtime
puts "Hello from Ruby #{RUBY_VERSION} (Offline)!"
langs = %w[Python Java C C++ JavaScript PHP Ruby Go Rust]
puts "Languages (#{langs.size}): #{langs.join(', ')}"
puts "Squares: #{(1..6).map { |n| n * n }.join(', ')}"
