"""dealer reviews: buyers rate dealerships 1-5 stars, dealers can reply

Revision ID: ec6535b03934
Revises: 3d7f54d88793
Create Date: 2026-12-08 12:36:36
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'ec6535b03934'
down_revision: Union[str, None] = '3d7f54d88793'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('dealer_reviews',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('dealership_id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('rating', sa.Integer(), nullable=False),
    sa.Column('comment', sa.Text(), nullable=False),
    sa.Column('reply', sa.Text(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.CheckConstraint('rating >= 1 AND rating <= 5', name=op.f('ck_dealer_reviews_rating_range')),
    sa.ForeignKeyConstraint(['dealership_id'], ['dealerships.id'], name=op.f('fk_dealer_reviews_dealership_id_dealerships'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_dealer_reviews_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_dealer_reviews')),
    sa.UniqueConstraint('dealership_id', 'user_id', name='uq_dealer_reviews_dealership_user')
    )
    with op.batch_alter_table('dealer_reviews', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_dealer_reviews_dealership_id'), ['dealership_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_dealer_reviews_user_id'), ['user_id'], unique=False)



def downgrade() -> None:
    with op.batch_alter_table('dealer_reviews', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_dealer_reviews_user_id'))
        batch_op.drop_index(batch_op.f('ix_dealer_reviews_dealership_id'))

    op.drop_table('dealer_reviews')
