import django.db.models.deletion
from django.db import migrations, models

SALES = {'orders': 'edit', 'service': 'edit', 'commissions': 'view'}
STOCK = {'new_cars': 'edit', 'used_cars': 'edit', 'parts': 'edit', 'accessories': 'edit', 'purchases': 'edit'}
# group name -> (slug, description, access): the same rights these three roles had when they were fixed in the code
ROLES = {
    'Admin': ('admin', 'Everything, including users, roles, shop settings and reports', {}),
    'Sales': ('sales', 'Orders, customers, deliveries, service and warranty', SALES),
    'Stock': ('stock', 'Cars, car parts, accessories, purchases and suppliers', STOCK),
}


def create_roles(apps, schema_editor):
    """Everybody keeps the role they have: the people are in the groups, which stay as they are."""
    Group = apps.get_model('auth', 'Group')
    StaffRole = apps.get_model('accounts', 'StaffRole')
    for name, (slug, description, access) in ROLES.items():
        group = Group.objects.get_or_create(name=name)[0]
        StaffRole.objects.get_or_create(slug=slug, defaults={
            'group': group, 'description': description, 'access': access})


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0003_staff_roles'),
        ('auth', '0012_alter_user_first_name_max_length'),
    ]

    operations = [
        migrations.CreateModel(
            name='StaffRole',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('slug', models.SlugField(unique=True)),
                ('description', models.CharField(blank=True, max_length=200)),
                ('access', models.JSONField(blank=True, default=dict)),
                ('group', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='staff_role', to='auth.group')),
            ],
        ),
        migrations.RunPython(create_roles, migrations.RunPython.noop),
    ]
