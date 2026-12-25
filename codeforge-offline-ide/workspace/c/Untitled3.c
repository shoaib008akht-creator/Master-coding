#include <stdio.h>
enum day
{
SUN, MON, TUE, WED, THU, FRI, SAT
};
int main()
{
    enum day today;
    today = THU;
    printf("Today day number is: %d\n", today);
    return 0;
}
