// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract IntegrityRegistry {
    address public immutable registrar;
    struct Entry { bytes32 digest; uint64 registeredAt; }
    mapping(bytes16 => uint64) public latest;
    mapping(bytes16 => mapping(uint64 => Entry)) public entries;
    event Registered(bytes16 indexed fileId, uint64 indexed version, bytes32 digest, address indexed writer);

    constructor(address writer) {
        require(writer != address(0), "missing writer");
        registrar = writer;
    }

    function register(bytes16 fileId, uint64 version, bytes32 digest) external {
        require(msg.sender == registrar, "unauthorized");
        require(fileId != bytes16(0) && digest != bytes32(0), "empty commitment");
        require(version == latest[fileId] + 1, "invalid version");
        entries[fileId][version] = Entry(digest, uint64(block.timestamp));
        latest[fileId] = version;
        emit Registered(fileId, version, digest, msg.sender);
    }

    function verify(bytes16 fileId, uint64 version, bytes32 digest) external view returns (bool) {
        Entry storage entry = entries[fileId][version];
        return entry.registeredAt != 0 && entry.digest == digest;
    }
}
