"""dealer accounts: dealerships, their team members and invites; listings.dealership_id

Revision ID: a57c2a9e5272
Revises: b7e3d1a9c5f2
Create Date: 2026-12-08 11:19:18
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a57c2a9e5272'
down_revision: Union[str, None] = 'b7e3d1a9c5f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('dealerships',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('owner_id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('slug', sa.String(length=140), nullable=False),
    sa.Column('phone', sa.String(length=30), nullable=False),
    sa.Column('email', sa.String(length=255), nullable=True),
    sa.Column('address', sa.String(length=300), nullable=False),
    sa.Column('city', sa.String(length=120), nullable=False),
    sa.Column('gst_number', sa.String(length=15), nullable=True),
    sa.Column('website', sa.String(length=300), nullable=True),
    sa.Column('description', sa.Text(), nullable=False),
    sa.Column('logo_url', sa.String(length=500), nullable=True),
    sa.Column('logo_key', sa.String(length=500), nullable=True),
    sa.Column('status', sa.Enum('pending', 'approved', 'rejected', 'suspended', name='dealershipstatus', native_enum=False, length=30), server_default='pending', nullable=False),
    sa.Column('rejection_reason', sa.String(length=500), nullable=True),
    sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.ForeignKeyConstraint(['owner_id'], ['users.id'], name=op.f('fk_dealerships_owner_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_dealerships'))
    )
    with op.batch_alter_table('dealerships', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_dealerships_city'), ['city'], unique=False)
        batch_op.create_index(batch_op.f('ix_dealerships_owner_id'), ['owner_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_dealerships_slug'), ['slug'], unique=True)
        batch_op.create_index(batch_op.f('ix_dealerships_status'), ['status'], unique=False)

    op.create_table('dealership_invites',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('dealership_id', sa.Integer(), nullable=False),
    sa.Column('email', sa.String(length=255), nullable=False),
    sa.Column('invited_by_id', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.ForeignKeyConstraint(['dealership_id'], ['dealerships.id'], name=op.f('fk_dealership_invites_dealership_id_dealerships'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['invited_by_id'], ['users.id'], name=op.f('fk_dealership_invites_invited_by_id_users'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_dealership_invites')),
    sa.UniqueConstraint('dealership_id', 'email', name='uq_dealership_invites_dealership_email')
    )
    with op.batch_alter_table('dealership_invites', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_dealership_invites_dealership_id'), ['dealership_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_dealership_invites_email'), ['email'], unique=False)

    op.create_table('dealership_members',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('dealership_id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('role', sa.Enum('owner', 'staff', name='dealerrole', native_enum=False, length=30), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.ForeignKeyConstraint(['dealership_id'], ['dealerships.id'], name=op.f('fk_dealership_members_dealership_id_dealerships'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_dealership_members_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_dealership_members')),
    sa.UniqueConstraint('user_id', name=op.f('uq_dealership_members_user_id'))
    )
    with op.batch_alter_table('dealership_members', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_dealership_members_dealership_id'), ['dealership_id'], unique=False)

    with op.batch_alter_table('listings', schema=None) as batch_op:
        batch_op.add_column(sa.Column('dealership_id', sa.Integer(), nullable=True))
        batch_op.create_index(batch_op.f('ix_listings_dealership_id'), ['dealership_id'], unique=False)
        batch_op.create_foreign_key(batch_op.f('fk_listings_dealership_id_dealerships'), 'dealerships', ['dealership_id'], ['id'], ondelete='SET NULL')



def downgrade() -> None:
    with op.batch_alter_table('listings', schema=None) as batch_op:
        batch_op.drop_constraint(batch_op.f('fk_listings_dealership_id_dealerships'), type_='foreignkey')
        batch_op.drop_index(batch_op.f('ix_listings_dealership_id'))
        batch_op.drop_column('dealership_id')

    with op.batch_alter_table('dealership_members', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_dealership_members_dealership_id'))

    op.drop_table('dealership_members')
    with op.batch_alter_table('dealership_invites', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_dealership_invites_email'))
        batch_op.drop_index(batch_op.f('ix_dealership_invites_dealership_id'))

    op.drop_table('dealership_invites')
    with op.batch_alter_table('dealerships', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_dealerships_status'))
        batch_op.drop_index(batch_op.f('ix_dealerships_slug'))
        batch_op.drop_index(batch_op.f('ix_dealerships_owner_id'))
        batch_op.drop_index(batch_op.f('ix_dealerships_city'))

    op.drop_table('dealerships')
