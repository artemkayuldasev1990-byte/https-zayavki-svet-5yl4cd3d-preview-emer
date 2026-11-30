export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const body = await request.json();
    const { building, entrance, floor, apartment, category, description, resident_name, phone, consent } = body;

    // Validation
    if (!building || !entrance || !floor || !apartment || !category || !description || !resident_name || !phone || !consent) {
      return new Response(JSON.stringify({ error: 'Все обязательные поля должны быть заполнены' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Phone format validation
    const phoneRegex = /^\+7\s\d{3}\s\d{3}\s\d{2}\s\d{2}$/;
    if (!phoneRegex.test(phone)) {
      return new Response(JSON.stringify({ error: 'Неверный формат телефона. Используйте: +7 999 123 45 67' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Generate ticket number
    const year = new Date().getFullYear();
    const countResp = await env.SUPABASE
      .from('requests')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', `${year}-01-01`)
      .lt('created_at', `${year + 1}-01-01`);
    const sequence = (countResp.count || 0) + 1;
    const ticket_number = `СВТ-${year}-${String(sequence).padStart(6, '0')}`;

    // Insert request
    const { data, error } = await env.SUPABASE
      .from('requests')
      .insert({
        ticket_number,
        building,
        entrance: parseInt(entrance),
        floor: parseInt(floor),
        apartment,
        category,
        description,
        resident_name,
        phone,
        consent: true,
        status: 'new',
        email_sent: false
      })
      .select()
      .single();

    if (error) {
      console.error('Supabase insert error:', error);
      return new Response(JSON.stringify({ error: 'Ошибка сохранения заявки' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Send email notification (async, don't block response)
    sendEmailNotification(env, data).catch(console.error);

    return new Response(JSON.stringify({
      success: true,
      ticket_number: data.ticket_number,
      id: data.id
    }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    console.error('Request creation error:', err);
    return new Response(JSON.stringify({ error: 'Внутренняя ошибка сервера' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  
  // Check if requesting single request by ID
  const id = url.searchParams.get('id');
  if (id) {
    const { data, error } = await env.SUPABASE
      .from('requests')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error || !data) {
      return new Response(JSON.stringify({ error: 'Заявка не найдена' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    
    return new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // List requests with filters
  const page = parseInt(url.searchParams.get('page')) || 1;
  const limit = parseInt(url.searchParams.get('limit')) || 20;
  const offset = (page - 1) * limit;

  let query = env.SUPABASE.from('requests').select('*', { count: 'exact' });

  // Filters
  const search = url.searchParams.get('search');
  if (search) {
    query = query.or(`ticket_number.ilike.%${search}%,resident_name.ilike.%${search}%,phone.ilike.%${search}%,apartment.ilike.%${search}%`);
  }
  
  const building = url.searchParams.get('building');
  if (building) query = query.eq('building', building);
  
  const entrance = url.searchParams.get('entrance');
  if (entrance) query = query.eq('entrance', parseInt(entrance));
  
  const category = url.searchParams.get('category');
  if (category) query = query.eq('category', category);
  
  const status = url.searchParams.get('status');
  if (status) query = query.eq('status', status);
  
  const dateFrom = url.searchParams.get('date_from');
  if (dateFrom) query = query.gte('created_at', dateFrom);
  
  const dateTo = url.searchParams.get('date_to');
  if (dateTo) query = query.lte('created_at', dateTo + 'T23:59:59');

  // Sorting
  const sort = url.searchParams.get('sort') || 'created_at';
  const order = url.searchParams.get('order') || 'desc';
  query = query.order(sort, { ascending: order === 'asc' });

  // Pagination
  query = query.range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    console.error('Supabase list error:', error);
    return new Response(JSON.stringify({ error: 'Ошибка загрузки заявок' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  return new Response(JSON.stringify({
    data: data || [],
    pagination: {
      page,
      limit,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / limit)
    }
  }), {
    headers: { 'Content-Type': 'application/json' }
  });
}

export async function onRequestPatch(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  
  if (!id) {
    return new Response(JSON.stringify({ error: 'ID заявки обязателен' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const body = await request.json();
    const { status, category, admin_comment, resolution } = body;

    const updates = {};
    if (status) updates.status = status;
    if (category) updates.category = category;
    if (admin_comment !== undefined) updates.admin_comment = admin_comment;
    if (resolution !== undefined) updates.resolution = resolution;
    updates.updated_at = new Date().toISOString();

    const { data, error } = await env.SUPABASE
      .from('requests')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Supabase update error:', error);
      return new Response(JSON.stringify({ error: 'Ошибка обновления заявки' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (!data) {
      return new Response(JSON.stringify({ error: 'Заявка не найдена' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    console.error('Request update error:', err);
    return new Response(JSON.stringify({ error: 'Внутренняя ошибка сервера' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function onRequestDelete(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  
  if (!id) {
    return new Response(JSON.stringify({ error: 'ID заявки обязателен' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const { error } = await env.SUPABASE
    .from('requests')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Supabase delete error:', error);
    return new Response(JSON.stringify({ error: 'Ошибка удаления заявки' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  return new Response(JSON.stringify({ success: true }), {
    headers: { 'Content-Type': 'application/json' }
  });
}

async function sendEmailNotification(env, request) {
  if (!env.RESEND_API_KEY) {
    console.warn('RESEND_API_KEY not configured, skipping email');
    // Update email_sent to false
    await env.SUPABASE
      .from('requests')
      .update({ email_sent: false, email_error: 'RESEND_API_KEY not configured' })
      .eq('id', request.id);
    return;
  }

  const categoryLabels = {
    intercom: '📞 Домофон',
    access: '🚪 Доступ / Дверь',
    cctv: '📹 Видеонаблюдение',
    equipment: '⚙️ Оборудование',
    other: '📦 Другое'
  };

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #0d9488; color: white; padding: 24px; border-radius: 12px 12px 0 0; }
        .content { background: #f9fafb; padding: 24px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px; }
        .field { margin-bottom: 16px; }
        .label { font-weight: 600; color: #374151; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; }
        .value { font-size: 16px; margin-top: 4px; }
        .ticket { font-family: 'SF Mono', Monaco, monospace; font-size: 18px; font-weight: 700; color: #0d9488; background: #ecfdf5; padding: 12px 16px; border-radius: 8px; display: inline-block; }
        .description { white-space: pre-wrap; background: white; padding: 16px; border-radius: 8px; border: 1px solid #e5e7eb; }
        .footer { margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb; font-size: 13px; color: #6b7280; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1 style="margin: 0; font-size: 20px;">Новая заявка от жителя</h1>
        <p style="margin: 8px 0 0; opacity: 0.9;">ЖК «Стремление к Свету»</p>
      </div>
      <div class="content">
        <div class="field">
          <div class="label">Номер заявки</div>
          <div class="value"><span class="ticket">${request.ticket_number}</span></div>
        </div>
        <div class="field">
          <div class="label">Дата и время</div>
          <div class="value">${new Date(request.created_at).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })}</div>
        </div>
        <div class="field">
          <div class="label">Адрес</div>
          <div class="value">Корпус ${request.building}, подъезд ${request.entrance}, этаж ${request.floor}, кв. ${request.apartment}</div>
        </div>
        <div class="field">
          <div class="label">Категория</div>
          <div class="value">${categoryLabels[request.category] || request.category}</div>
        </div>
        <div class="field">
          <div class="label">Жилец</div>
          <div class="value">${request.resident_name}</div>
        </div>
        <div class="field">
          <div class="label">Телефон</div>
          <div class="value"><a href="tel:${request.phone.replace(/\s/g, '')}" style="color: #0d9488;">${request.phone}</a></div>
        </div>
        <div class="field">
          <div class="label">Описание проблемы</div>
          <div class="value description">${request.description}</div>
        </div>
        <div class="footer">
          <p>Заявка зарегистрирована в системе. Войдите в админ-панель для изменения статуса и добавления комментариев.</p>
          <p style="margin-top: 8px;"><a href="${env.ADMIN_URL || 'https://your-domain.pages.dev'}/admin.html" style="color: #0d9488;">Открыть админ-панель →</a></p>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Заявки ЖК Стремление к Свету <noreply@your-domain.com>',
        to: ['yuldasheff.artem@yandex.ru'],
        subject: `Новая заявка ${request.ticket_number} — ${categoryLabels[request.category] || request.category}`,
        html
      })
    });

    const result = await response.json();
    
    if (response.ok) {
      await env.SUPABASE
        .from('requests')
        .update({ email_sent: true, email_id: result.id })
        .eq('id', request.id);
    } else {
      console.error('Resend error:', result);
      await env.SUPABASE
        .from('requests')
        .update({ email_sent: false, email_error: JSON.stringify(result) })
        .eq('id', request.id);
    }
  } catch (err) {
    console.error('Email send error:', err);
    await env.SUPABASE
      .from('requests')
      .update({ email_sent: false, email_error: err.message })
      .eq('id', request.id);
  }
}
