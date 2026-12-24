// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @notice Commits opaque batch identifiers to immutable Merkle roots.
contract OPQueueAudit is AccessControl {
    bytes32 public constant ANCHORER_ROLE = keccak256("ANCHORER_ROLE");
    address public immutable owner;
    struct Anchor { bytes32 root; uint256 timestamp; address submittedBy; }
    mapping(bytes32 => Anchor) private anchors;
    event BatchAnchored(bytes32 indexed batchId, bytes32 root, address indexed submittedBy, uint256 timestamp);

    constructor() {
        owner = msg.sender;
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ANCHORER_ROLE, msg.sender);
    }

    function anchorBatch(bytes32 batchId, bytes32 root) external {
        require(hasRole(ANCHORER_ROLE, msg.sender), "Not authorized");
        require(batchId != bytes32(0), "Invalid batch ID");
        require(root != bytes32(0), "Invalid root");
        require(anchors[batchId].root == bytes32(0), "Already anchored");
        anchors[batchId] = Anchor(root, block.timestamp, msg.sender);
        emit BatchAnchored(batchId, root, msg.sender, block.timestamp);
    }

    function getAnchor(bytes32 batchId) external view returns (bytes32 root, uint256 timestamp, address submittedBy) {
        Anchor memory a = anchors[batchId];
        return (a.root, a.timestamp, a.submittedBy);
    }
}
