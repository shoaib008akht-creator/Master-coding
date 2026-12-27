#!/usr/bin/env perl
print "Hello from Perl $^V (Offline)!\n";
my $sum = 0; $sum += $_ for (1..10);
print "Sum 1..10 = $sum\n";
