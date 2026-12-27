using System;

class Program
{
    static void Main()
    {
        Console.WriteLine("Hello from C# (.NET Offline)!");
        int sum = 0;
        for (int i = 1; i <= 10; i++) sum += i;
        Console.WriteLine($"Sum of 1..10 = {sum}");
    }
}
