import { ethers } from 'hardhat';
import { expect } from 'chai';
describe('OPQueueAudit', () => {
  const id = ethers.id('batch'),
    root = ethers.id('root');
  async function fixture() {
    const c = await ethers.deployContract('OPQueueAudit');
    await c.waitForDeployment();
    return c;
  }
  it('stores the owner commitment and emits its timestamp', async () => {
    const c = await fixture(),
      owner = (await ethers.getSigners())[0]!;
    const tx = await c.getFunction('anchorBatch')(id, root);
    const receipt = await tx.wait(),
      block = await ethers.provider.getBlock(receipt.blockNumber);
    await expect(tx)
      .to.emit(c, 'BatchAnchored')
      .withArgs(id, root, owner.address, block!.timestamp);
    expect(await c.getFunction('getAnchor')(id)).to.deep.equal([
      root,
      BigInt(block!.timestamp),
      owner.address,
    ]);
  });
  it('rejects duplicate commitments', async () => {
    const c = await fixture();
    await c.getFunction('anchorBatch')(id, root);
    await expect(c.getFunction('anchorBatch')(id, root)).to.be.revertedWith(
      'Already anchored',
    );
  });
  it('rejects non-owners', async () => {
    const c = await fixture();
    await expect(
      c.connect((await ethers.getSigners())[1]!).getFunction('anchorBatch')(
        id,
        root,
      ),
    ).to.be.revertedWith('Not authorized');
  });
  it('separates delegated anchoring from administration and honors revocation', async () => {
    const c = await fixture(),
      [, operator] = await ethers.getSigners();
    const role = await c.getFunction('ANCHORER_ROLE')();
    const delegated = c.connect(operator!);
    await expect(delegated.getFunction('grantRole')(role, operator!.address)).to
      .be.reverted;
    await c.getFunction('grantRole')(role, operator!.address);
    await delegated.getFunction('anchorBatch')(id, root);
    expect((await c.getFunction('getAnchor')(id))[2]).to.equal(
      operator!.address,
    );
    await expect(c.getFunction('anchorBatch')(id, root)).to.be.revertedWith(
      'Already anchored',
    );
    await c.getFunction('revokeRole')(role, operator!.address);
    await expect(
      delegated.getFunction('anchorBatch')(ethers.id('another'), root),
    ).to.be.revertedWith('Not authorized');
  });
  it('rejects zero IDs and roots', async () => {
    const c = await fixture();
    await expect(
      c.getFunction('anchorBatch')(ethers.ZeroHash, root),
    ).to.be.revertedWith('Invalid batch ID');
    await expect(
      c.getFunction('anchorBatch')(id, ethers.ZeroHash),
    ).to.be.revertedWith('Invalid root');
  });
  it('returns zeros for an unknown batch', async () => {
    const c = await fixture();
    expect(await c.getFunction('getAnchor')(id)).to.deep.equal([
      ethers.ZeroHash,
      0n,
      ethers.ZeroAddress,
    ]);
  });
});
