"""loyalty points: ledger, points held on offers, points used on won auctions

Revision ID: b7e3d1a9c5f2
Revises: 3f9c2b7e1a40
Create Date: 2026-11-30 12:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b7e3d1a9c5f2'
down_revision: Union[str, None] = '3f9c2b7e1a40'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'loyalty_entries',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('points', sa.Integer(), nullable=False),
        sa.Column('kind', sa.String(length=20), nullable=False),
        sa.Column('description', sa.String(length=200), nullable=False),
        sa.Column('key', sa.String(length=80), nullable=False),
        sa.Column('listing_id', sa.Integer(), nullable=True),
        sa.Column('offer_id', sa.Integer(), nullable=True),
        sa.Column('auction_id', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_loyalty_entries_user_id_users'), ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['listing_id'], ['listings.id'], name=op.f('fk_loyalty_entries_listing_id_listings'), ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['offer_id'], ['offers.id'], name=op.f('fk_loyalty_entries_offer_id_offers'), ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['auction_id'], ['auctions.id'], name=op.f('fk_loyalty_entries_auction_id_auctions'), ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_loyalty_entries')),
        sa.UniqueConstraint('key', name=op.f('uq_loyalty_entries_key')),
    )
    with op.batch_alter_table('loyalty_entries', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_loyalty_entries_user_id'), ['user_id'], unique=False)
    with op.batch_alter_table('offers', schema=None) as batch_op:
        batch_op.add_column(sa.Column('points_used', sa.Integer(), server_default='0', nullable=False))
    with op.batch_alter_table('auctions', schema=None) as batch_op:
        batch_op.add_column(sa.Column('winner_points_used', sa.Integer(), server_default='0', nullable=False))


def downgrade() -> None:
    with op.batch_alter_table('auctions', schema=None) as batch_op:
        batch_op.drop_column('winner_points_used')
    with op.batch_alter_table('offers', schema=None) as batch_op:
        batch_op.drop_column('points_used')
    with op.batch_alter_table('loyalty_entries', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_loyalty_entries_user_id'))
    op.drop_table('loyalty_entries')
