// C++20 (G++) — Compiled & Run Offline
#include <algorithm>
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> nums = {42, 7, 19, 3, 28, 15, 99, 11};
    std::sort(nums.begin(), nums.end());
    std::cout << "Hello from C++20 (Offline G++)!\nSorted: ";
    for (int n : nums) std::cout << n << ' ';
    std::cout << "\nSum = " << std::accumulate(nums.begin(), nums.end(), 0) << '\n';
    return 0;
}
