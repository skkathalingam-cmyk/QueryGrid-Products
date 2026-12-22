package com.adminserver.users.exception;

public class MaximumLicenseAllocationReachedException extends RuntimeException {
    public MaximumLicenseAllocationReachedException(int allocatedUsers, int maxCounters) {
        super("License allocation exceeds the maximum: " + allocatedUsers
                + " users would be allocated, but this license allows " + maxCounters + ".");
    }
}