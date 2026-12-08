"""test drive bookings: buyers ask for a time, sellers confirm or decline

Revision ID: 3d7f54d88793
Revises: a57c2a9e5272
Create Date: 2026-12-08 12:18:55
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '3d7f54d88793'
down_revision: Union[str, None] = 'a57c2a9e5272'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('test_drives',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('listing_id', sa.Integer(), nullable=False),
    sa.Column('buyer_id', sa.Integer(), nullable=False),
    sa.Column('scheduled_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('phone', sa.String(length=30), nullable=False),
    sa.Column('note', sa.String(length=500), nullable=True),
    sa.Column('seller_note', sa.String(length=500), nullable=True),
    sa.Column('status', sa.Enum('requested', 'confirmed', 'declined', 'cancelled', name='testdrivestatus', native_enum=False, length=30), server_default='requested', nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.ForeignKeyConstraint(['buyer_id'], ['users.id'], name=op.f('fk_test_drives_buyer_id_users'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['listing_id'], ['listings.id'], name=op.f('fk_test_drives_listing_id_listings'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_test_drives'))
    )
    with op.batch_alter_table('test_drives', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_test_drives_buyer_id'), ['buyer_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_test_drives_listing_id'), ['listing_id'], unique=False)
        batch_op.create_index('ix_test_drives_listing_status', ['listing_id', 'status'], unique=False)
        batch_op.create_index(batch_op.f('ix_test_drives_scheduled_at'), ['scheduled_at'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('test_drives', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_test_drives_scheduled_at'))
        batch_op.drop_index('ix_test_drives_listing_status')
        batch_op.drop_index(batch_op.f('ix_test_drives_listing_id'))
        batch_op.drop_index(batch_op.f('ix_test_drives_buyer_id'))

    op.drop_table('test_drives')
