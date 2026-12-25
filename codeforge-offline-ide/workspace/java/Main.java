// Java (OpenJDK) — Compiled & Run Offline
import java.util.Arrays;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from Java " + System.getProperty("java.version") + " (Offline)!");
        List<String> langs = Arrays.asList("Python", "Java", "C", "C++", "HTML", "JavaScript", "PHP", "Ruby");
        System.out.println("Supported (" + langs.size() + "): " + String.join(", ", langs));
        int sum = 0;
        for (int i = 1; i <= 100; i++) sum += i;
        System.out.println("Sum of 1..100 = " + sum);
    }
}
